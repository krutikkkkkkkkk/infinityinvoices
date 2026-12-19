import "server-only"

import { and, asc, clients, db, documents, eq, lateFeeApplications, lineItems } from "@infinity/db"
import { getNextDocumentNumber } from "@/lib/document-number-server"
import { isTemplateType } from "@/lib/generate-document-html"
import { parseTemplateColors } from "@/lib/document-style"
import { roundMoney } from "@/lib/invoice-balance"
import { syncInvoiceSettlement } from "@/lib/invoice-settlement"
import { getPlanForUser } from "@/lib/plan-server"
import { CURRENCIES, type DocumentFormData, type DocumentStatus } from "@/lib/types"
import { consumeUsage } from "@/lib/usage"
import { UserError } from "@/lib/services/errors"

// Document operations for one user, shared by the dashboard's server actions and the MCP server.
// Every function takes the `userId` its caller has already authenticated (session or access token)
// and scopes each query to it: there is no row-level security behind these.

type DocumentRow = typeof documents.$inferSelect
type LineItemRow = typeof lineItems.$inferSelect

const DOCUMENT_TYPES: DocumentRow["type"][] = ["invoice", "quotation"]
export const DOCUMENT_STATUSES: DocumentStatus[] = ["draft", "sent", "paid", "overdue", "cancelled"]

/** Totals and the document columns shared by create and update. */
export function documentValues(formData: DocumentFormData) {
  // Calculate totals based on include_tax toggle
  const includeTax = formData.include_tax !== false
  const lineItemsWithTotals = formData.line_items.map((item) => ({
    ...item,
    tax_percent: includeTax ? item.tax_percent : 0,
    line_total: item.quantity * item.rate * (includeTax ? (1 + item.tax_percent / 100) : 1),
  }))

  const subtotal = lineItemsWithTotals.reduce(
    (sum, item) => sum + item.quantity * item.rate,
    0
  )

  const taxTotal = includeTax
    ? lineItemsWithTotals.reduce(
        (sum, item) => sum + (item.quantity * item.rate * item.tax_percent) / 100,
        0
      )
    : 0

  let discountAmount = 0
  if (formData.discount_type === "percentage") {
    discountAmount = (subtotal * formData.discount_value) / 100
  } else if (formData.discount_type === "fixed") {
    discountAmount = formData.discount_value
  }

  const grandTotal = subtotal + taxTotal - discountAmount

  const values = {
    type: formData.type,
    number: formData.number,
    issue_date: formData.issue_date,
    due_date: formData.due_date || null,
    valid_until: formData.valid_until || null,
    status: formData.status,
    currency: formData.currency,
    client_id: formData.client_id || null,
    client_name: formData.client_name || null,
    client_email: formData.client_email || null,
    client_address: formData.client_address || null,
    client_gst_id: formData.client_gst_id || null,
    subtotal,
    tax_total: taxTotal,
    discount_type: formData.discount_type,
    discount_value: formData.discount_value,
    grand_total: grandTotal,
    notes: formData.notes || null,
    terms: formData.terms || null,
    payment_methods: formData.payment_methods || [],
    payment_method_type: formData.payment_methods?.[0] || null,
    payment_method: formData.payment_method || null,
    upi_id: formData.upi_id || null,
    paypal_email: formData.paypal_email || null,
    bank_name: formData.bank_name || null,
    bank_account_name: formData.bank_account_name || null,
    bank_account_number: formData.bank_account_number || null,
    bank_routing_number: formData.bank_routing_number || null,
    bank_swift_code: formData.bank_swift_code || null,
    include_tax: includeTax,
  }

  const items = (documentId: string) =>
    lineItemsWithTotals.map((item, index) => ({
      document_id: documentId,
      name: item.name,
      description: item.description || null,
      quantity: item.quantity,
      rate: item.rate,
      tax_percent: item.tax_percent,
      line_total: item.line_total,
      sort_order: index,
    }))

  return { values, items }
}

/**
 * Server-side checks on form input before it is saved: the enum columns are plain text in the
 * database, and client_id must be one of the user's own clients (it is a bare FK, so any user's
 * client id would otherwise be accepted and later joined on).
 */
async function assertValidDocumentInput(userId: string, formData: DocumentFormData) {
  if (!DOCUMENT_TYPES.includes(formData.type)) throw new UserError("Invalid document type")
  if (!DOCUMENT_STATUSES.includes(formData.status)) throw new UserError("Invalid status")
  if (!CURRENCIES.some((c) => c.value === formData.currency)) throw new UserError("Invalid currency")
  if (formData.discount_type != null && formData.discount_type !== "percentage" && formData.discount_type !== "fixed") {
    throw new UserError("Invalid discount type")
  }
  if (formData.client_id) {
    const [client] = await db
      .select({ id: clients.id })
      .from(clients)
      .where(and(eq(clients.id, formData.client_id), eq(clients.user_id, userId)))
      .limit(1)
    if (!client) throw new UserError("Client not found")
  }
}

/**
 * The late fee the cron added to an invoice's grand_total, or 0. The fee lives only in grand_total
 * (not in the line items), so anything that recomputes or copies the total has to account for it.
 */
export async function appliedLateFee(userId: string, documentId: string) {
  const [fee] = await db
    .select({ amount: lateFeeApplications.amount })
    .from(lateFeeApplications)
    .where(and(eq(lateFeeApplications.document_id, documentId), eq(lateFeeApplications.user_id, userId)))
    .limit(1)
  return roundMoney(fee?.amount ?? 0)
}

/**
 * Copies a document's content into a new draft (duplicate / quotation → invoice). `lateFee` is the
 * fee applied to the source, left out of the copy: the new draft has no late fee of its own.
 */
function copyOf(source: DocumentRow, userId: string, type: DocumentRow["type"], number: string, lateFee = 0) {
  return {
    user_id: userId,
    type,
    number,
    issue_date: new Date().toISOString().split("T")[0],
    due_date: source.due_date,
    status: "draft" as const,
    currency: source.currency,
    client_id: source.client_id,
    client_name: source.client_name,
    client_email: source.client_email,
    client_address: source.client_address,
    client_gst_id: source.client_gst_id,
    subtotal: source.subtotal,
    tax_total: source.tax_total,
    discount_type: source.discount_type,
    discount_value: source.discount_value,
    grand_total: roundMoney(Number(source.grand_total) - lateFee),
    include_tax: source.include_tax,
    notes: source.notes,
    terms: source.terms,
    payment_method: source.payment_method,
    upi_id: source.upi_id,
    payment_methods: source.payment_methods ?? [],
    payment_method_type: source.payment_method_type ?? null,
    paypal_email: source.paypal_email ?? null,
    bank_name: source.bank_name ?? null,
    bank_account_name: source.bank_account_name ?? null,
    bank_account_number: source.bank_account_number ?? null,
    bank_routing_number: source.bank_routing_number ?? null,
    bank_swift_code: source.bank_swift_code ?? null,
  }
}

function copyLineItems(items: LineItemRow[], documentId: string) {
  return items.map((item, index) => ({
    document_id: documentId,
    name: item.name,
    description: item.description,
    quantity: item.quantity,
    rate: item.rate,
    tax_percent: item.tax_percent,
    line_total: item.line_total || item.quantity * item.rate * (1 + item.tax_percent / 100),
    sort_order: item.sort_order ?? index,
  }))
}

function usageLimitError(limit: number, usageType: "invoice" | "quotation") {
  return new UserError(
    `USAGE_LIMIT_EXCEEDED:You've reached your monthly limit of ${limit} ${usageType}s. Upgrade to Pro for unlimited ${usageType}s.`
  )
}

/** Creates a document with its line items, counting it against the monthly limit. Returns its id. */
export async function createDocumentForUser(userId: string, formData: DocumentFormData): Promise<string> {
  await assertValidDocumentInput(userId, formData)

  // Check usage limits
  const usageType = formData.type === "invoice" ? "invoice" : "quotation"
  const { allowed, limit } = await consumeUsage(userId, usageType)
  if (!allowed) throw usageLimitError(limit, usageType)

  const { values, items } = documentValues(formData)

  // Create document
  const [document] = await db
    .insert(documents)
    .values({ ...values, user_id: userId })
    .returning({ id: documents.id })

  // Create line items
  if (formData.line_items.length > 0) {
    try {
      await db.insert(lineItems).values(items(document.id))
    } catch (error) {
      // Rollback document creation
      await db.delete(documents).where(and(eq(documents.id, document.id), eq(documents.user_id, userId)))
      throw error
    }
  }

  return document.id
}

/** Replaces a document's content and line items. */
export async function updateDocumentForUser(userId: string, id: string, formData: DocumentFormData) {
  await assertValidDocumentInput(userId, formData)
  const { values, items } = documentValues(formData)
  // A late fee already applied stays owed: it isn't a line item, so add it back to the new total
  const lateFee = await appliedLateFee(userId, id)

  // Update document; the returned row proves it belongs to the user before line items are touched
  const updated = await db
    .update(documents)
    .set(lateFee ? { ...values, grand_total: values.grand_total + lateFee } : values)
    .where(and(eq(documents.id, id), eq(documents.user_id, userId)))
    .returning({ id: documents.id, type: documents.type, amount_paid: documents.amount_paid, credit_total: documents.credit_total })

  if (updated.length === 0) {
    throw new UserError("Document not found")
  }

  // Delete existing line items and recreate
  await db.delete(lineItems).where(eq(lineItems.document_id, id))

  if (formData.line_items.length > 0) {
    await db.insert(lineItems).values(items(id))
  }

  // A new total changes what is still owed: with payments or credits on record, recompute the
  // status so a paid invoice whose total went up reopens (and one now covered becomes paid)
  const [row] = updated
  if (row.type === "invoice" && (Number(row.amount_paid) > 0 || Number(row.credit_total) > 0)) {
    await syncInvoiceSettlement(userId, id)
  }
}

/** Copies a document into a new draft with the next number in its series. Returns the new id. */
export async function duplicateDocumentForUser(userId: string, id: string): Promise<string> {
  // Get the original document with line items
  const original = await db.query.documents.findFirst({
    where: and(eq(documents.id, id), eq(documents.user_id, userId)),
    with: { line_items: { orderBy: [asc(lineItems.sort_order)] } },
  })

  if (!original) {
    throw new UserError("Document not found")
  }

  // Check usage limits before duplicating
  const usageType = original.type === "invoice" ? "invoice" : "quotation"
  const { allowed, limit } = await consumeUsage(userId, usageType)
  if (!allowed) throw usageLimitError(limit, usageType)

  const [newNumber, lateFee] = await Promise.all([
    getNextDocumentNumber(userId, original.type),
    appliedLateFee(userId, original.id),
  ])

  // Create new document
  const [newDoc] = await db
    .insert(documents)
    .values(copyOf(original, userId, original.type, newNumber, lateFee))
    .returning({ id: documents.id })

  if (!newDoc) {
    throw new UserError("Failed to duplicate document")
  }

  // Copy line items
  if (original.line_items.length > 0) {
    await db.insert(lineItems).values(copyLineItems(original.line_items, newDoc.id))
  }

  return newDoc.id
}

export async function setDocumentStatusForUser(userId: string, id: string, status: string): Promise<boolean> {
  if (!DOCUMENT_STATUSES.includes(status as DocumentStatus)) {
    throw new UserError("Invalid status")
  }

  const updated = await db
    .update(documents)
    .set({ status: status as DocumentStatus })
    .where(and(eq(documents.id, id), eq(documents.user_id, userId)))
    .returning({ id: documents.id })

  return updated.length > 0
}

/** Copies a quotation into a new draft invoice. Returns the invoice's id. */
export async function convertQuotationToInvoiceForUser(userId: string, id: string): Promise<string> {
  // Get the quotation
  const quotation = await db.query.documents.findFirst({
    where: and(eq(documents.id, id), eq(documents.user_id, userId), eq(documents.type, "quotation")),
    with: { line_items: { orderBy: [asc(lineItems.sort_order)] } },
  })

  if (!quotation) {
    throw new UserError("Quotation not found")
  }

  // Check usage limits before converting (after the lookup, so a wrong id doesn't use up the limit)
  const { allowed, limit } = await consumeUsage(userId, "invoice")
  if (!allowed) throw usageLimitError(limit, "invoice")

  const newNumber = await getNextDocumentNumber(userId, "invoice")

  // Create invoice
  const [invoice] = await db
    .insert(documents)
    .values(copyOf(quotation, userId, "invoice", newNumber))
    .returning({ id: documents.id })

  if (!invoice) {
    throw new UserError("Failed to convert to invoice")
  }

  // Copy line items
  if (quotation.line_items.length > 0) {
    await db.insert(lineItems).values(copyLineItems(quotation.line_items, invoice.id))
  }

  return invoice.id
}

/**
 * Turns on the public link for a document (Pro only), or updates the template and colours it
 * renders with. Returns the token for /invoice/[token], or an error (returned rather than thrown so
 * production builds don't mask the message).
 */
export async function enableShareLinkForUser(
  userId: string,
  id: string,
  style: { template?: unknown; colors?: unknown }
): Promise<{ token: string; error?: never } | { token?: never; error: string }> {
  const plan = await getPlanForUser(userId)
  if (!plan.shareLinks) {
    return { error: "PRO_REQUIRED:Share links are a Pro feature. Upgrade to Pro to share invoices via link." }
  }

  const [row] = await db
    .update(documents)
    .set({
      share_enabled: true,
      share_template: isTemplateType(style.template) ? style.template : "classic",
      share_colors: parseTemplateColors(style.colors) ?? null,
    })
    .where(and(eq(documents.id, id), eq(documents.user_id, userId)))
    .returning({ share_token: documents.share_token })

  if (!row) {
    return { error: "Document not found" }
  }

  return { token: row.share_token }
}
