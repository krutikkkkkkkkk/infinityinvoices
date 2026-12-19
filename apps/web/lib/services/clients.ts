import "server-only"

import { and, clients, db, documents, eq, gt, isNull, notExists, or } from "@infinity/db"
import { getPlanForUser } from "@/lib/plan-server"
import { canAddClient, PRO_PLAN, type Plan } from "@/lib/plans"

// Client operations for one user, shared by the dashboard's server actions and the MCP server.
// Callers have already authenticated `userId`; every query is scoped to it.

export interface ClientInput {
  name: string
  company_name: string
  contact_person: string
  email: string
  phone: string
  address: string
  gst_id: string
  pan_number: string
  auto_reminder: boolean
}

type Result = { error?: string; id?: string }

/** Auto reminders send email, which is Pro / Lifetime only. */
export function canUseAutoReminders(plan: Plan) {
  return plan.id === PRO_PLAN.id
}

function toRow(input: ClientInput) {
  return {
    name: input.name.trim(),
    company_name: input.company_name || null,
    contact_person: input.contact_person || null,
    email: input.email || null,
    phone: input.phone || null,
    address: input.address || null,
    gst_id: input.gst_id || null,
    pan_number: input.pan_number || null,
    auto_reminder: Boolean(input.auto_reminder),
  }
}

export async function addClientForUser(userId: string, input: ClientInput): Promise<Result> {
  if (!input.name?.trim()) return { error: "Client name is required" }

  // The Free plan caps how many clients you can have (Pro/Lifetime are unlimited)
  const plan = await getPlanForUser(userId)
  const count = await db.$count(clients, eq(clients.user_id, userId))
  if (!canAddClient(plan, count)) {
    return {
      error: `The ${plan.name} plan includes up to ${plan.limits.clients} clients. Upgrade to Pro for unlimited clients.`,
    }
  }

  // Free plans can't turn auto reminders on (the cron also skips them, but don't store a dead setting)
  const row = { ...toRow(input), auto_reminder: canUseAutoReminders(plan) && Boolean(input.auto_reminder) }
  const [created] = await db
    .insert(clients)
    .values({ ...row, user_id: userId })
    .returning({ id: clients.id })
  return { id: created.id }
}

export async function updateClientForUser(userId: string, clientId: string, input: ClientInput): Promise<Result> {
  if (!input.name?.trim()) return { error: "Client name is required" }

  // On a Free plan the reminder setting is left as it was, so editing details can't turn it on
  const plan = await getPlanForUser(userId)
  const { auto_reminder, ...details } = toRow(input)
  const updated = await db
    .update(clients)
    .set(canUseAutoReminders(plan) ? { ...details, auto_reminder } : details)
    .where(and(eq(clients.id, clientId), eq(clients.user_id, userId)))
    .returning({ id: clients.id })
  if (!updated.length) return { error: "Client not found" }

  return { id: clientId }
}

/**
 * Deletes a client, unless they have an invoice with money received on it (paid, or partly paid):
 * those clients are kept so the money received stays tied to who paid it.
 *
 * A client's invoices are the ones linked by id plus older ones that only carry the client's name,
 * the same set the client page shows. Other documents keep the client details printed on them;
 * their client_id is set to null by the foreign key.
 */
export async function deleteClientForUser(userId: string, clientId: string): Promise<Result> {
  const [client] = await db
    .select({ name: clients.name })
    .from(clients)
    .where(and(eq(clients.id, clientId), eq(clients.user_id, userId)))
    .limit(1)
  if (!client) return { error: "Client not found" }

  const paidInvoices = and(
    eq(documents.user_id, userId),
    eq(documents.type, "invoice"),
    // Partly paid invoices stay sent / overdue but have amount_paid recorded
    or(eq(documents.status, "paid"), gt(documents.amount_paid, 0)),
    or(eq(documents.client_id, clientId), and(isNull(documents.client_id), eq(documents.client_name, client.name)))
  )

  // The check is part of the delete itself, so an invoice marked paid in between can't slip through
  const deleted = await db
    .delete(clients)
    .where(
      and(
        eq(clients.id, clientId),
        eq(clients.user_id, userId),
        notExists(db.select({ id: documents.id }).from(documents).where(paidInvoices))
      )
    )
    .returning({ id: clients.id })
  if (deleted.length) return { id: clientId }

  const paidCount = await db.$count(documents, paidInvoices)
  if (!paidCount) return { error: "Client not found" }
  return {
    error: `${client.name} has ${paidCount} paid or partly paid ${paidCount === 1 ? "invoice" : "invoices"}, so this client can't be deleted.`,
  }
}
