import "server-only"

import { and, creditNotes, db, desc, documents, eq, like, paymentRecords, sql } from "@infinity/db"
import { roundMoney } from "@/lib/invoice-balance"
import { syncInvoiceSettlement } from "@/lib/invoice-settlement"
import { UserError } from "@/lib/services/errors"

// Payments and credit notes against one user's invoices, shared by the dashboard's server actions
// and the MCP server. Callers have already authenticated `userId`; every query is scoped to it.

/** Open balance computed from the settlement tables (the source of truth, not the cached columns). */
async function openBalance(userId: string, documentId: string, grandTotal: number | string) {
  const [payments, credits] = await Promise.all([
    db.select({ amount: paymentRecords.amount }).from(paymentRecords).where(and(eq(paymentRecords.document_id, documentId), eq(paymentRecords.user_id, userId))),
    db.select({ amount: creditNotes.amount }).from(creditNotes).where(and(eq(creditNotes.document_id, documentId), eq(creditNotes.user_id, userId))),
  ])
  const paid = roundMoney(payments.reduce((sum, row) => sum + Number(row.amount), 0))
  const credited = roundMoney(credits.reduce((sum, row) => sum + Number(row.amount), 0))
  const remaining = Math.max(0, roundMoney(Number(grandTotal) - paid - credited))
  return { paid, credited, remaining }
}

async function loadInvoice(userId: string, documentId: string) {
  const [document] = await db
    .select({ id: documents.id, grand_total: documents.grand_total, status: documents.status })
    .from(documents)
    .where(and(eq(documents.id, documentId), eq(documents.user_id, userId), eq(documents.type, "invoice")))
    .limit(1)
  if (!document) throw new UserError("Invoice not found")
  if (document.status === "cancelled") throw new UserError("This invoice is cancelled")
  return document
}

/** Records a payment and returns the invoice's settlement afterwards. */
export async function recordPaymentForUser(
  userId: string,
  input: {
    documentId: string
    amount: number
    paidAt: string
    method?: string
    reference?: string
    notes?: string
  }
) {
  const amount = roundMoney(input.amount)
  if (!Number.isFinite(Number(input.amount)) || amount <= 0) throw new UserError("Enter a valid payment amount")
  const paidAt = new Date(input.paidAt)
  if (Number.isNaN(paidAt.getTime())) throw new UserError("Enter a valid payment date")

  const document = await loadInvoice(userId, input.documentId)
  const { remaining } = await openBalance(userId, input.documentId, document.grand_total)
  if (remaining <= 0) throw new UserError("This invoice is already settled")
  if (amount > remaining) throw new UserError(`Payment cannot exceed the remaining balance of ${remaining.toFixed(2)}`)

  await db.insert(paymentRecords).values({
    user_id: userId,
    document_id: input.documentId,
    amount,
    paid_at: paidAt.toISOString(),
    method: input.method?.trim() || null,
    reference: input.reference?.trim() || null,
    notes: input.notes?.trim() || null,
  })

  // Partial payments keep the invoice open (sent / overdue); a full one marks it paid
  return syncInvoiceSettlement(userId, input.documentId)
}

/** Next CN number, based on the highest existing one so deleted notes never cause duplicates. */
async function nextCreditNoteNumber(userId: string) {
  const [last] = await db
    .select({ number: creditNotes.number })
    .from(creditNotes)
    .where(and(eq(creditNotes.user_id, userId), like(creditNotes.number, "CN-%")))
    // By length first: as text, "-10000" sorts below "-9999"
    .orderBy(desc(sql`length(${creditNotes.number})`), desc(creditNotes.number))
    .limit(1)
  const lastNumber = Number(String(last?.number || "").replace(/\D/g, "")) || 0
  return `CN-${String(lastNumber + 1).padStart(4, "0")}`
}

/** Issues a credit note and returns its number with the invoice's settlement afterwards. */
export async function issueCreditNoteForUser(userId: string, input: { documentId: string; amount: number; reason: string }) {
  const amount = roundMoney(input.amount)
  const reason = (input.reason || "").trim()
  if (!Number.isFinite(Number(input.amount)) || amount <= 0) throw new UserError("Enter a valid credit amount")
  if (!reason) throw new UserError("A reason is required for a credit note")

  const document = await loadInvoice(userId, input.documentId)
  const { remaining } = await openBalance(userId, input.documentId, document.grand_total)
  if (remaining <= 0) throw new UserError("This invoice is already settled")
  if (amount > remaining) throw new UserError(`Credit cannot exceed the remaining balance of ${remaining.toFixed(2)}`)

  const number = await nextCreditNoteNumber(userId)
  await db.insert(creditNotes).values({
    user_id: userId,
    document_id: input.documentId,
    number,
    amount,
    reason,
  })

  const settlement = await syncInvoiceSettlement(userId, input.documentId)
  return { number, settlement }
}
