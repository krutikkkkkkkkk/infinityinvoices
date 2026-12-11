import "server-only"

import { z } from "zod"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { and, clients, db, documents, eq } from "@infinity/db"
import type { McpUser } from "@/lib/mcp/auth"
import { amount, CREATE, documentUrl, fail, guarded, ok, SEND, text, uuid } from "@/lib/mcp/helpers"
import { sendInvoiceReminder } from "@/lib/reminders"
import { sendDocumentEmailForUser } from "@/lib/services/send-document"
import { issueCreditNoteForUser, recordPaymentForUser } from "@/lib/services/settlement"

type Settlement = { paid: number; credited: number; refunded: number; remaining: number; status: string }

const settlementOut = (documentId: string, settlement: Settlement) => ({
  document_id: documentId,
  status: settlement.status,
  amount_paid: settlement.paid,
  credit_total: settlement.credited,
  balance_due: settlement.remaining,
  url: documentUrl(documentId),
})

export function registerPaymentTools(server: McpServer, user: McpUser) {
  server.registerTool(
    "record_payment",
    {
      title: "Record payment",
      description:
        "Records money received against an invoice. A partial payment keeps the invoice open; once payments and credit notes cover the total it is marked paid. The amount is in the invoice's currency and can't exceed the balance due. Each call adds a payment, so don't repeat it for the same money.",
      inputSchema: {
        document_id: uuid("The invoice's id, from list_documents."),
        amount,
        paid_at: z.string().trim().max(40).optional().describe("When the money arrived: YYYY-MM-DD or an ISO 8601 date-time. Default: now."),
        method: text(50).optional().describe('How it was paid, e.g. "Bank transfer", "UPI", "Cash".'),
        reference: text(200).optional().describe("Transaction or cheque reference."),
        notes: text(1000).optional(),
      },
      annotations: CREATE,
    },
    guarded(
      "record_payment",
      async (input: { document_id: string; amount: number; paid_at?: string; method?: string; reference?: string; notes?: string }) => {
        const settlement = await recordPaymentForUser(user.id, {
          documentId: input.document_id,
          amount: input.amount,
          paidAt: input.paid_at || new Date().toISOString(),
          method: input.method,
          reference: input.reference,
          notes: input.notes,
        })
        return ok(settlementOut(input.document_id, settlement))
      }
    )
  )

  server.registerTool(
    "issue_credit_note",
    {
      title: "Issue credit note",
      description:
        "Reduces what the client owes on an invoice without a payment (a discount after the fact, a billing correction, goods returned). The amount can't exceed the balance due, and a reason is required. To give back money the client already paid, the user issues a refund note in the dashboard instead.",
      inputSchema: {
        document_id: uuid("The invoice's id, from list_documents."),
        amount,
        reason: text(500).min(1).describe("Printed on the credit note."),
      },
      annotations: CREATE,
    },
    guarded("issue_credit_note", async (input: { document_id: string; amount: number; reason: string }) => {
      const { number, settlement } = await issueCreditNoteForUser(user.id, {
        documentId: input.document_id,
        amount: input.amount,
        reason: input.reason,
      })
      return ok({ credit_note_number: number, ...settlementOut(input.document_id, settlement) })
    })
  )

  server.registerTool(
    "send_document_email",
    {
      title: "Email invoice or quotation",
      description:
        "Emails an invoice or quotation with its PDF attached, from the user's business (Pro and Lifetime plans only). THIS SENDS A REAL EMAIL THAT CANNOT BE UNDONE: confirm the document and the recipient with the user before calling it. The recipient defaults to the client email on the document. A draft is marked as sent afterwards. Can take up to a minute.",
      inputSchema: {
        document_id: uuid("The document's id, from list_documents."),
        recipient_email: z.string().trim().email().max(320).optional().describe("Default: the client email on the document."),
        message: text(2000).optional().describe("A short personal note shown at the top of the email."),
      },
      annotations: SEND,
    },
    guarded("send_document_email", async (input: { document_id: string; recipient_email?: string; message?: string }) => {
      const [document] = await db
        .select({ client_email: documents.client_email })
        .from(documents)
        .where(and(eq(documents.id, input.document_id), eq(documents.user_id, user.id)))
        .limit(1)
      if (!document) return fail("Document not found")

      const recipient = input.recipient_email || document.client_email
      if (!recipient) return fail("This document has no client email. Pass recipient_email, or add the email with update_document.")

      const result = await sendDocumentEmailForUser(user.id, {
        documentId: input.document_id,
        recipientEmail: recipient,
        message: input.message,
      })
      if (!result.ok) return fail(result.error)
      return ok({ sent: true, number: result.number, recipient: result.recipient, url: documentUrl(input.document_id) })
    })
  )

  server.registerTool(
    "send_payment_reminder",
    {
      title: "Email payment reminder",
      description:
        "Emails the client a payment reminder for an unpaid invoice, with the invoice attached and the balance due (Pro and Lifetime plans only). THIS SENDS A REAL EMAIL THAT CANNOT BE UNDONE: confirm with the user first. It goes to the client email on the invoice. Not available for paid or cancelled invoices, or for clients whose reminders the user has switched off. Can take up to a minute.",
      inputSchema: { document_id: uuid("The invoice's id, from list_documents.") },
      annotations: SEND,
    },
    guarded("send_payment_reminder", async ({ document_id }: { document_id: string }) => {
      const [invoice] = await db
        .select({ client_id: documents.client_id })
        .from(documents)
        .where(and(eq(documents.id, document_id), eq(documents.user_id, user.id), eq(documents.type, "invoice")))
        .limit(1)
      if (!invoice) return fail("Invoice not found")

      // Same rule as the dashboard's reminder button: a client with reminders switched off gets none
      if (invoice.client_id) {
        const [client] = await db
          .select({ auto_reminder: clients.auto_reminder })
          .from(clients)
          .where(and(eq(clients.id, invoice.client_id), eq(clients.user_id, user.id)))
          .limit(1)
        if (client && !client.auto_reminder) {
          return fail("Reminders are switched off for this client. The user can turn them on from the Clients page.")
        }
      }

      // Re-checks ownership, the paid plan, the invoice status and the monthly email limit
      const sent = await sendInvoiceReminder(user.id, document_id)
      return ok({ sent: true, number: sent.number, recipient: sent.email, url: documentUrl(document_id) })
    })
  )
}
