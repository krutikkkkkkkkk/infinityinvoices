"use server"

import { revalidatePath } from "next/cache"
import { and, clients, db, eq } from "@infinity/db"
import { requireUser } from "@/lib/auth/server"
import { getPlanForUser } from "@/lib/plan-server"
import {
  addClientForUser,
  canUseAutoReminders,
  deleteClientForUser,
  updateClientForUser,
  type ClientInput,
} from "@/lib/services/clients"

// Don't re-export types from this file (`export type { ClientInput }`): in a "use server" module the
// production build turns every export into a runtime reference, and a type-only one crashes the
// module (ReferenceError), taking every action here down with it. Import types from lib/services.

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
  // Refused while the client has a paid invoice
  const { error } = await deleteClientForUser(user.id, clientId)
  if (error) return { error }

  revalidateClients(clientId)
  return {}
}
