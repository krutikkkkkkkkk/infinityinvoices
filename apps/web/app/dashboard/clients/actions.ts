"use server"

import { revalidatePath } from "next/cache"
import { and, clients, db, eq } from "@infinity/db"
import { requireUser } from "@/lib/auth/server"
import { getPlanForUser } from "@/lib/plan-server"
import { addClientForUser, canUseAutoReminders, updateClientForUser, type ClientInput } from "@/lib/services/clients"

export type { ClientInput }

type Result = { error?: string }

const AUTO_REMINDER_PRO_ERROR = "Auto reminders are a Pro feature. Upgrade to Pro to email clients before and after the due date."

function revalidateClients(clientId?: string) {
  revalidatePath("/dashboard/clients")
  if (clientId) revalidatePath(`/dashboard/clients/${clientId}`)
}

export async function addClient(input: ClientInput): Promise<Result> {
  const user = await requireUser()
  const { error } = await addClientForUser(user.id, input)
  if (error) return { error }

  revalidateClients()
  return {}
}

export async function updateClient(clientId: string, input: ClientInput): Promise<Result> {
  const user = await requireUser()
  const { error } = await updateClientForUser(user.id, clientId, input)
  if (error) return { error }

  revalidateClients(clientId)
  return {}
}

export async function setClientAutoReminder(clientId: string, enabled: boolean): Promise<Result> {
  const user = await requireUser()
  // Turning reminders off is always allowed, so a downgraded user can still clear the setting
  if (enabled && !canUseAutoReminders(await getPlanForUser(user.id))) return { error: AUTO_REMINDER_PRO_ERROR }

  const updated = await db
    .update(clients)
    .set({ auto_reminder: Boolean(enabled) })
    .where(and(eq(clients.id, clientId), eq(clients.user_id, user.id)))
    .returning({ id: clients.id })
  if (!updated.length) return { error: "Client not found" }

  revalidateClients(clientId)
  return {}
}

export async function deleteClient(clientId: string): Promise<Result> {
  const user = await requireUser()

  // Documents keep the client details printed on them; client_id is set to null by the FK
  const deleted = await db
    .delete(clients)
    .where(and(eq(clients.id, clientId), eq(clients.user_id, user.id)))
    .returning({ id: clients.id })
  if (!deleted.length) return { error: "Client not found" }

  revalidateClients(clientId)
  return {}
}
