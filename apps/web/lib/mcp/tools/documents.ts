import "server-only"

import { z } from "zod"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { and, asc, clients, creditNotes, db, desc, documents, eq, lineItems, ne, paymentRecords, refundNotes } from "@infinity/db"
import { getProfile, syncOverdueStatuses } from "@/lib/dashboard/overview"
import { listDocuments } from "@/lib/document-list"
import { getNextDocumentNumber } from "@/lib/document-number-server"
import type { McpUser } from "@/lib/mcp/auth"
import {
  CREATE,
  currency,
  documentSummary,
  documentUrl,
  fail,
  guarded,
  isoDate,
  MAX_AMOUNT,
  ok,
  READ,
  text,
  UPDATE,
  uuid,
} from "@/lib/mcp/helpers"
import { getInvoiceBalance, roundMoney } from "@/lib/invoice-balance"
import { getPlanForUser } from "@/lib/plan-server"
import {
  convertQuotationToInvoiceForUser,
  createDocumentForUser,
  DOCUMENT_STATUSES,
  documentValues,
  duplicateDocumentForUser,
  enableShareLinkForUser,
  setDocumentStatusForUser,
  updateDocumentForUser,
} from "@/lib/services/documents"
import { getShareLinkUrl } from "@/lib/site-url"
import type { Currency, DocumentFormData, DocumentStatus, PaymentMethodType, Profile } from "@/lib/types"

const DOCUMENT_TYPE = z.enum(["invoice", "quotation"])
const PAYMENT_METHOD = z.enum(["bank", "upi", "paypal", "other"])
const STATUS = z.enum(DOCUMENT_STATUSES as [DocumentStatus, ...DocumentStatus[]])

const lineItem = z.object({
  name: text(300).min(1).describe("What is being billed."),
  description: text(2000).optional(),
  quantity: z.number().finite().positive().max(1_000_000),
  rate: z.number().finite().min(0).max(999_999_999).describe("Price per unit before tax, in the document's currency."),
  tax_percent: z.number().min(0).max(100).optional().describe("Tax on this line, e.g. 18 for 18% GST. Default 0."),
})
type LineItemInput = z.infer<typeof lineItem>

const discount = z.object({
  type: z.enum(["percentage", "fixed"]),
  value: z.number().finite().min(0).max(MAX_AMOUNT).describe("Percent of the subtotal (0-100), or a fixed amount."),
})

/** Fields shared by create_document and update_document (all optional here). */
const contentFields = {
  client_name: text(200).optional().describe("Name printed on the document. Defaults to the client's name when client_id is given."),
  client_email: z.union([z.string().trim().email().max(320), z.literal("")]).optional(),
  client_address: text(1000).optional(),
  client_gst_id: text(50).optional(),
  number: text(50).min(1).optional().describe("Document number. Leave out to use the next number in the user's series."),
  issue_date: isoDate.optional().describe("YYYY-MM-DD."),
  currency: currency.optional(),
  notes: text(5000).optional().describe("Shown on the document."),
  terms: text(5000).optional().describe("Terms and conditions shown on the document."),
  include_tax: z.boolean().optional().describe("false makes this a no-tax document: tax_percent on every line is ignored."),
  payment_methods: z.array(PAYMENT_METHOD).max(4).optional().describe("Payment options printed on the document, using the details saved in the user's settings."),
}
type ContentInput = {
  client_name?: string
  client_email?: string
  client_address?: string
  client_gst_id?: string
  number?: string
  issue_date?: string
  currency?: string
  notes?: string
  terms?: string
  include_tax?: boolean
  payment_methods?: PaymentMethodType[]
}

const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

/** New documents offer the payment methods that have details saved in settings (as the form does). */
function defaultPaymentMethods(profile: Profile | null): PaymentMethodType[] {
  const methods: PaymentMethodType[] = []
  if (profile?.upi_id) methods.push("upi")
  if (profile?.paypal_email) methods.push("paypal")
  if (profile?.bank_name || profile?.bank_account_number) methods.push("bank")
  return methods
}

const toFormItems = (items: LineItemInput[]) =>
  items.map((item) => ({
    name: item.name,
    description: item.description ?? "",
    quantity: item.quantity,
    rate: item.rate,
    tax_percent: item.tax_percent ?? 0,
  }))

/** Checks the service layer doesn't make: dates in order and totals the money columns can hold. */
function checkDocument(formData: DocumentFormData): string | null {
  if (formData.due_date && formData.due_date < formData.issue_date) return "The due date can't be before the issue date"
  if (formData.discount_type === "percentage" && formData.discount_value > 100) return "A percentage discount can't be more than 100"
  const { values } = documentValues(formData)
  if (values.grand_total < 0) return "The discount is larger than the document total"
  if (values.grand_total > MAX_AMOUNT) return "The document total is too large"
  return null
}

async function findClient(userId: string, clientId: string) {
  const [client] = await db
    .select()
    .from(clients)
    .where(and(eq(clients.id, clientId), eq(clients.user_id, userId)))
    .limit(1)
  return client
}

/** Another of the user's documents of the same type already has this number. */
async function numberTaken(userId: string, type: "invoice" | "quotation", number: string, exceptId?: string) {
  const [row] = await db
    .select({ id: documents.id })
    .from(documents)
    .where(
      and(
        eq(documents.user_id, userId),
        eq(documents.type, type),
        eq(documents.number, number),
        exceptId ? ne(documents.id, exceptId) : undefined
      )
    )
    .limit(1)
  return Boolean(row)
}

/** A document with everything attached to it, shaped for the assistant. Null when it isn't the user's. */
export async function loadDocument(userId: string, where: { id: string } | { number: string; type?: "invoice" | "quotation" }) {
  const rows = await db.query.documents.findMany({
    where: and(
      eq(documents.user_id, userId),
      "id" in where ? eq(documents.id, where.id) : eq(documents.number, where.number),
      "id" in where || !where.type ? undefined : eq(documents.type, where.type)
    ),
    with: {
      line_items: { orderBy: [asc(lineItems.sort_order)] },
      // The children carry their own user_id: filter on it as well as on the parent
      payment_records: { where: eq(paymentRecords.user_id, userId), orderBy: [asc(paymentRecords.paid_at)] },
      credit_notes: { where: eq(creditNotes.user_id, userId), orderBy: [asc(creditNotes.issued_at)] },
      refund_notes: { where: eq(refundNotes.user_id, userId), orderBy: [asc(refundNotes.refunded_at)] },
    },
    orderBy: [desc(documents.created_at)],
    limit: 2,
  })
  if (rows.length === 0) return null
  if (rows.length > 1) return "ambiguous" as const

  const doc = rows[0]
  const plan = await getPlanForUser(userId)
  const isInvoice = doc.type === "invoice"
  const balance = getInvoiceBalance(doc)

  return {
    ...documentSummary(doc),
    valid_until: doc.valid_until ? doc.valid_until.slice(0, 10) : null,
    client_email: doc.client_email,
    client_address: doc.client_address,
    client_gst_id: doc.client_gst_id,
    include_tax: doc.include_tax,
    subtotal: doc.subtotal,
    tax_total: doc.tax_total,
    discount: doc.discount_type ? { type: doc.discount_type, value: doc.discount_value } : null,
    line_items: doc.line_items.map((item) => ({
      name: item.name,
      description: item.description,
      quantity: item.quantity,
      rate: item.rate,
      tax_percent: item.tax_percent,
      line_total: item.line_total,
    })),
    notes: doc.notes,
    terms: doc.terms,
    payment_methods: doc.payment_methods,
    ...(isInvoice
      ? {
          refund_total: roundMoney(doc.refund_total),
          is_settled: balance.isSettled,
          late_fee: doc.late_fee_type ? { type: doc.late_fee_type, value: doc.late_fee_value } : null,
          reminders_sent: doc.reminder_count,
          last_reminder_sent: doc.last_reminder_sent,
          payments: doc.payment_records.map((p) => ({
            id: p.id,
            amount: p.amount,
            paid_at: p.paid_at,
            method: p.method,
            reference: p.reference,
            notes: p.notes,
          })),
          credit_notes: doc.credit_notes.map((c) => ({ number: c.number, amount: c.amount, reason: c.reason, issued_at: c.issued_at })),
          refund_notes: doc.refund_notes.map((r) => ({
            number: r.number,
            amount: r.amount,
            reason: r.reason,
            method: r.method,
            refunded_at: r.refunded_at,
          })),
        }
      : {}),
    // The public link only works while sharing is on and the owner is on a paid plan
    share_url: doc.share_enabled && plan.shareLinks ? getShareLinkUrl(doc.share_token) : null,
    created_at: doc.created_at,
    updated_at: doc.updated_at,
  }
}

async function documentResult(userId: string, id: string) {
  const document = await loadDocument(userId, { id })
  return document && document !== "ambiguous" ? ok(document) : fail("Document not found")
}

export function registerDocumentTools(server: McpServer, user: McpUser) {
  server.registerTool(
    "list_documents",
    {
      title: "List invoices or quotations",
      description:
        "A page of the user's invoices or quotations, newest first by default, with the total number matching the filters. Invoices include amount_paid and balance_due. Search matches the document number and client name.",
      inputSchema: {
        type: DOCUMENT_TYPE,
        status: STATUS.optional().describe("Only documents with this status. Overdue = sent and past the due date."),
        search: text(100).optional(),
        client_id: z.string().uuid().optional().describe("Only documents for this client."),
        issued_from: isoDate.optional().describe("Issue date on or after, YYYY-MM-DD."),
        issued_to: isoDate.optional().describe("Issue date on or before, YYYY-MM-DD."),
        sort: z.enum(["created_at", "issue_date", "grand_total"]).optional().describe("Default created_at."),
        order: z.enum(["asc", "desc"]).optional().describe("Default desc."),
        page: z.number().int().min(1).max(10_000).optional().describe("Default 1."),
        page_size: z.number().int().min(1).max(50).optional().describe("Default 20."),
      },
      annotations: READ,
    },
    guarded(
      "list_documents",
      async (input: {
        type: "invoice" | "quotation"
        status?: DocumentStatus
        search?: string
        client_id?: string
        issued_from?: string
        issued_to?: string
        sort?: string
        order?: string
        page?: number
        page_size?: number
      }) => {
        // Past-due invoices are flipped to overdue on read, as the dashboard does
        await syncOverdueStatuses(user.id)

        const page = input.page ?? 1
        const pageSize = input.page_size ?? 20
        const { rows, total } = await listDocuments({
          userId: user.id,
          type: input.type,
          status: input.status ?? "all",
          search: input.search ?? "",
          clientId: input.client_id,
          from: input.issued_from,
          to: input.issued_to,
          sort: input.sort ?? "created_at",
          order: input.order ?? "desc",
          page,
          pageSize,
        })
        return ok({
          total,
          page,
          page_size: pageSize,
          documents: rows.map((row) =>
            documentSummary({ ...row, amount_paid: row.amount_paid ?? 0, credit_total: row.credit_total ?? 0 })
          ),
        })
      }
    )
  )

  server.registerTool(
    "get_document",
    {
      title: "Get invoice or quotation",
      description:
        "One invoice or quotation in full: line items, totals, client details and, for invoices, payments, credit notes, refund notes and the balance due. Look it up by document_id, or by its number (e.g. INV-0042).",
      inputSchema: {
        document_id: z.string().uuid().optional().describe("The document's id, from list_documents."),
        number: text(50).optional().describe("The document number, if you don't have the id."),
        type: DOCUMENT_TYPE.optional().describe("Narrows a lookup by number."),
      },
      annotations: READ,
    },
    guarded("get_document", async ({ document_id, number, type }: { document_id?: string; number?: string; type?: "invoice" | "quotation" }) => {
      if (!document_id && !number) return fail("Pass document_id or number")
      await syncOverdueStatuses(user.id)
      const document = await loadDocument(user.id, document_id ? { id: document_id } : { number: number!, type })
      if (!document) return fail("Document not found")
      if (document === "ambiguous") return fail("More than one document has that number. Use list_documents and pass the document_id.")
      return ok(document)
    })
  )

  server.registerTool(
    "create_document",
    {
      title: "Create invoice or quotation",
      description:
        "Creates an invoice or quotation as a draft and returns it with computed totals. Pass client_id for a saved client (their details are copied onto the document), or client_name for a one-off. The number, currency, issue date, due date (invoices: 30 days) and validity (quotations: 30 days) default sensibly, and payment details come from the user's settings. Counts against the plan's monthly limit. Nothing is sent to the client: use send_document_email for that.",
      inputSchema: {
        type: DOCUMENT_TYPE,
        client_id: z.string().uuid().optional().describe("A saved client, from list_clients."),
        ...contentFields,
        due_date: isoDate.optional().describe("Invoices: payment due date. Default: 30 days after the issue date."),
        valid_until: isoDate.optional().describe("Quotations: last day the quote is valid. Default: 30 days after the issue date."),
        line_items: z.array(lineItem).min(1).max(100),
        discount: discount.optional().describe("Discount on the subtotal."),
        status: z.enum(["draft", "sent"]).optional().describe('Default "draft". Use "sent" only if the user has already delivered it themselves.'),
      },
      annotations: CREATE,
    },
    guarded(
      "create_document",
      async (
        input: ContentInput & {
          type: "invoice" | "quotation"
          client_id?: string
          due_date?: string
          valid_until?: string
          line_items: LineItemInput[]
          discount?: z.infer<typeof discount>
          status?: "draft" | "sent"
        }
      ) => {
        const client = input.client_id ? await findClient(user.id, input.client_id) : null
        if (input.client_id && !client) return fail("Client not found")
        const clientName = input.client_name || client?.name
        if (!clientName) return fail("Pass client_id for a saved client or client_name for a one-off client")

        if (input.number && (await numberTaken(user.id, input.type, input.number))) {
          return fail(`Another ${input.type} already has the number ${input.number}. Leave number out to use the next one.`)
        }

        const profile = await getProfile(user.id)
        const issueDate = input.issue_date ?? new Date().toISOString().slice(0, 10)
        const methods = input.payment_methods ?? defaultPaymentMethods(profile)

        const formData: DocumentFormData = {
          type: input.type,
          number: input.number ?? (await getNextDocumentNumber(user.id, input.type)),
          issue_date: issueDate,
          due_date: input.due_date ?? (input.type === "invoice" ? addDays(issueDate, 30) : ""),
          valid_until: input.type === "quotation" ? (input.valid_until ?? addDays(issueDate, 30)) : "",
          status: input.status ?? "draft",
          currency: (input.currency ?? profile?.default_currency ?? "INR") as Currency,
          client_id: client?.id ?? null,
          client_name: clientName,
          client_email: input.client_email ?? client?.email ?? "",
          client_address: input.client_address ?? client?.address ?? "",
          client_gst_id: input.client_gst_id ?? client?.gst_id ?? "",
          notes: input.notes ?? "",
          terms: input.terms ?? "",
          payment_methods: methods,
          payment_method_type: methods[0] ?? null,
          payment_method: "",
          upi_id: profile?.upi_id ?? "",
          paypal_email: profile?.paypal_email ?? "",
          bank_name: profile?.bank_name ?? "",
          bank_account_name: profile?.bank_account_name ?? "",
          bank_account_number: profile?.bank_account_number ?? "",
          bank_routing_number: profile?.bank_routing_number ?? "",
          bank_swift_code: profile?.bank_swift_code ?? "",
          discount_type: input.discount?.type ?? null,
          discount_value: input.discount?.value ?? 0,
          include_tax: input.include_tax ?? true,
          line_items: toFormItems(input.line_items),
        }

        const problem = checkDocument(formData)
        if (problem) return fail(problem)

        const id = await createDocumentForUser(user.id, formData)
        return documentResult(user.id, id)
      }
    )
  )

  server.registerTool(
    "update_document",
    {
      title: "Update invoice or quotation",
      description:
        "Edits an existing invoice or quotation. Only the fields you pass are changed. line_items, when passed, REPLACES every existing line, so include the lines that should stay. Totals are recomputed; the status is not changed (use set_document_status). Editing a document that was already sent changes what the client sees on its share link, so confirm with the user first.",
      inputSchema: {
        document_id: uuid("The document's id, from list_documents."),
        client_id: z.string().uuid().nullable().optional().describe("Switch to another saved client (their details replace the ones on the document), or null to unlink."),
        ...contentFields,
        due_date: z.union([isoDate, z.literal("")]).optional().describe("YYYY-MM-DD, or an empty string to clear it."),
        valid_until: z.union([isoDate, z.literal("")]).optional().describe("Quotations. YYYY-MM-DD, or an empty string to clear it."),
        line_items: z.array(lineItem).min(1).max(100).optional().describe("Replaces all existing lines."),
        discount: discount.nullable().optional().describe("New discount, or null to remove it."),
      },
      annotations: UPDATE,
    },
    guarded(
      "update_document",
      async ({
        document_id,
        ...patch
      }: ContentInput & {
        document_id: string
        client_id?: string | null
        due_date?: string
        valid_until?: string
        line_items?: LineItemInput[]
        discount?: z.infer<typeof discount> | null
      }) => {
        const existing = await db.query.documents.findFirst({
          where: and(eq(documents.id, document_id), eq(documents.user_id, user.id)),
          with: { line_items: { orderBy: [asc(lineItems.sort_order)] } },
        })
        if (!existing) return fail("Document not found")

        // A newly chosen client's details replace the ones on the document, unless given explicitly
        const client = patch.client_id ? await findClient(user.id, patch.client_id) : null
        if (patch.client_id && !client) return fail("Client not found")
        const snapshot = client
          ? { name: client.name, email: client.email, address: client.address, gst_id: client.gst_id }
          : { name: existing.client_name, email: existing.client_email, address: existing.client_address, gst_id: existing.client_gst_id }

        const number = patch.number ?? existing.number
        if (number !== existing.number && (await numberTaken(user.id, existing.type, number, existing.id))) {
          return fail(`Another ${existing.type} already has the number ${number}.`)
        }

        const methods = (patch.payment_methods ?? existing.payment_methods ?? []) as PaymentMethodType[]
        const discountPatch =
          patch.discount === undefined
            ? { discount_type: existing.discount_type, discount_value: existing.discount_value }
            : { discount_type: patch.discount?.type ?? null, discount_value: patch.discount?.value ?? 0 }

        const formData: DocumentFormData = {
          type: existing.type,
          number,
          issue_date: patch.issue_date ?? existing.issue_date,
          due_date: patch.due_date ?? existing.due_date ?? "",
          valid_until: patch.valid_until ?? existing.valid_until?.slice(0, 10) ?? "",
          status: existing.status,
          currency: (patch.currency ?? existing.currency) as Currency,
          client_id: patch.client_id === undefined ? existing.client_id : (client?.id ?? null),
          client_name: patch.client_name ?? snapshot.name ?? "",
          client_email: patch.client_email ?? snapshot.email ?? "",
          client_address: patch.client_address ?? snapshot.address ?? "",
          client_gst_id: patch.client_gst_id ?? snapshot.gst_id ?? "",
          notes: patch.notes ?? existing.notes ?? "",
          terms: patch.terms ?? existing.terms ?? "",
          payment_methods: methods,
          payment_method_type: methods[0] ?? null,
          payment_method: existing.payment_method ?? "",
          upi_id: existing.upi_id ?? "",
          paypal_email: existing.paypal_email ?? "",
          bank_name: existing.bank_name ?? "",
          bank_account_name: existing.bank_account_name ?? "",
          bank_account_number: existing.bank_account_number ?? "",
          bank_routing_number: existing.bank_routing_number ?? "",
          bank_swift_code: existing.bank_swift_code ?? "",
          ...discountPatch,
          include_tax: patch.include_tax ?? existing.include_tax,
          line_items: patch.line_items
            ? toFormItems(patch.line_items)
            : existing.line_items.map((item) => ({
                name: item.name,
                description: item.description ?? "",
                quantity: item.quantity,
                rate: item.rate,
                tax_percent: item.tax_percent,
              })),
        }

        const problem = checkDocument(formData)
        if (problem) return fail(problem)

        await updateDocumentForUser(user.id, existing.id, formData)
        return documentResult(user.id, existing.id)
      }
    )
  )

  server.registerTool(
    "set_document_status",
    {
      title: "Set document status",
      description:
        'Sets the status of an invoice or quotation: draft, sent, paid, overdue or cancelled. To record money received on an invoice use record_payment instead: it keeps the balance and marks the invoice paid once it is settled. Setting "sent" does not email anything.',
      inputSchema: { document_id: uuid("The document's id, from list_documents."), status: STATUS },
      annotations: UPDATE,
    },
    guarded("set_document_status", async ({ document_id, status }: { document_id: string; status: DocumentStatus }) => {
      const found = await setDocumentStatusForUser(user.id, document_id, status)
      if (!found) return fail("Document not found")
      const [row] = await db
        .select()
        .from(documents)
        .where(and(eq(documents.id, document_id), eq(documents.user_id, user.id)))
        .limit(1)
      return row ? ok(documentSummary(row)) : fail("Document not found")
    })
  )

  server.registerTool(
    "duplicate_document",
    {
      title: "Duplicate invoice or quotation",
      description:
        "Copies an invoice or quotation into a new draft dated today with the next number in the series. Handy for repeat billing: duplicate, then update_document. Counts against the plan's monthly limit.",
      inputSchema: { document_id: uuid("The document to copy.") },
      annotations: CREATE,
    },
    guarded("duplicate_document", async ({ document_id }: { document_id: string }) => {
      const id = await duplicateDocumentForUser(user.id, document_id)
      return documentResult(user.id, id)
    })
  )

  server.registerTool(
    "convert_quotation_to_invoice",
    {
      title: "Convert quotation to invoice",
      description:
        "Creates a new draft invoice with the quotation's client, line items and totals. The quotation itself is left as it is. Counts against the plan's monthly invoice limit.",
      inputSchema: { document_id: uuid("The quotation's id.") },
      annotations: CREATE,
    },
    guarded("convert_quotation_to_invoice", async ({ document_id }: { document_id: string }) => {
      const id = await convertQuotationToInvoiceForUser(user.id, document_id)
      return documentResult(user.id, id)
    })
  )

  server.registerTool(
    "create_share_link",
    {
      title: "Create public share link",
      description:
        "Returns a public link where anyone who has it can view and download the document, turning sharing on if it is off (Pro and Lifetime plans only). Give the link to the user; it is not sent to the client.",
      inputSchema: { document_id: uuid("The document's id, from list_documents.") },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    guarded("create_share_link", async ({ document_id }: { document_id: string }) => {
      const [existing] = await db
        .select({ share_enabled: documents.share_enabled, share_token: documents.share_token })
        .from(documents)
        .where(and(eq(documents.id, document_id), eq(documents.user_id, user.id)))
        .limit(1)
      if (!existing) return fail("Document not found")

      // Already shared: keep the template and colours the user chose in the dashboard
      if (existing.share_enabled) {
        const plan = await getPlanForUser(user.id)
        if (!plan.shareLinks) return fail("Share links are a Pro feature. Upgrade to Pro to share invoices via link.")
        return ok({ share_url: getShareLinkUrl(existing.share_token), document_url: documentUrl(document_id) })
      }

      const result = await enableShareLinkForUser(user.id, document_id, {})
      if (result.error !== undefined) return fail(result.error)
      return ok({ share_url: getShareLinkUrl(result.token), document_url: documentUrl(document_id) })
    })
  )
}
