"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { and, clients, db, documents, eq, inArray, lineItems, paymentRecords, profiles } from "@infinity/db"
import { requireUser } from "@/lib/auth/server"
import { getPlanForUser } from "@/lib/plan-server"
import { roundMoney } from "@/lib/invoice-balance"
import { startOfToday, toISODate } from "@/lib/date-range"
import { CURRENCIES, type Currency } from "@/lib/types"
import {
  EMAIL_PATTERN,
  IMPORT_CHUNK_SIZE,
  ISO_DATE_PATTERN,
  LIMITS,
  MAX_AMOUNT,
  MAX_IMPORT_INVOICES,
  MAX_LINE_ITEMS,
  computeImportTotals,
  importedStatus,
} from "@/lib/import/invoice-import"

const PRO_REQUIRED =
  "PRO_REQUIRED:Importing invoices is a Pro feature. Upgrade to Pro to bring your pending invoices over from another app."

const CURRENCY_CODES = CURRENCIES.map((c) => c.value) as [Currency, ...Currency[]]

const isoDate = z
  .string()
  .regex(ISO_DATE_PATTERN)
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), "Invalid date")
const text = (max: number) => z.string().trim().max(max)
const optionalText = (max: number) => text(max).nullable().transform((v) => v || null)
const money = z.number().finite().min(0).max(MAX_AMOUNT)

// Everything from the browser is re-checked here: the wizard's preview is only a convenience
const invoiceSchema = z.object({
  number: text(LIMITS.number).min(1),
  issue_date: isoDate,
  due_date: isoDate.nullable(),
  currency: z.enum(CURRENCY_CODES),
  client: z.object({
    name: text(LIMITS.clientName).min(1),
    email: z.string().trim().max(LIMITS.email).regex(EMAIL_PATTERN).nullable(),
    phone: optionalText(LIMITS.phone),
    address: optionalText(LIMITS.address),
    gst_id: optionalText(LIMITS.gstId),
  }),
  line_items: z
    .array(
      z.object({
        name: text(LIMITS.itemName).min(1),
        description: optionalText(LIMITS.itemDescription),
        quantity: z.number().finite().positive().max(99_999_999),
        rate: money,
        tax_percent: z.number().finite().min(0).max(100),
      })
    )
    .min(1)
    .max(MAX_LINE_ITEMS),
  total: money.nullable(),
  amount_paid: money,
  notes: optionalText(LIMITS.notes),
})

const batchSchema = z.object({
  invoices: z.array(invoiceSchema).min(1).max(IMPORT_CHUNK_SIZE),
  createClients: z.boolean(),
})

export type ImportBatchResult =
  | { error: string }
  | { imported: number; clientsCreated: number; skipped: { number: string; reason: string }[] }

/** Invoice numbers from the file that the user already has, so the preview can flag them. */
export async function findExistingInvoiceNumbers(numbers: unknown): Promise<string[]> {
  const user = await requireUser()
  const parsed = z.array(text(LIMITS.number)).max(MAX_IMPORT_INVOICES).safeParse(numbers)
  if (!parsed.success || parsed.data.length === 0) return []

  const rows = await db
    .select({ number: documents.number })
    .from(documents)
    .where(and(eq(documents.user_id, user.id), eq(documents.type, "invoice"), inArray(documents.number, parsed.data)))
  return rows.map((r) => r.number)
}

const key = (value: string | null | undefined) => (value ?? "").trim().toLowerCase()

/**
 * Imports one chunk of pending invoices (Pro / Lifetime). Invoice numbers the user already has are
 * skipped, so re-running an import is safe. Each chunk is written in a single transaction: its
 * invoices, line items, prior payments and new clients either all land or none do.
 */
export async function importInvoices(input: unknown): Promise<ImportBatchResult> {
  const user = await requireUser()

  const plan = await getPlanForUser(user.id)
  if (!plan.invoiceImport) return { error: PRO_REQUIRED }

  const parsed = batchSchema.safeParse(input)
  if (!parsed.success) return { error: "Some invoices in this file couldn't be read. Check the file and try again." }
  const { invoices, createClients } = parsed.data

  const numbers = invoices.map((i) => i.number)
  const [existingRows, userClients, [profile]] = await Promise.all([
    db
      .select({ number: documents.number })
      .from(documents)
      .where(and(eq(documents.user_id, user.id), eq(documents.type, "invoice"), inArray(documents.number, numbers))),
    db
      .select({ id: clients.id, name: clients.name, company_name: clients.company_name, email: clients.email })
      .from(clients)
      .where(eq(clients.user_id, user.id)),
    db
      .select({
        upi_id: profiles.upi_id,
        paypal_email: profiles.paypal_email,
        bank_name: profiles.bank_name,
        bank_account_name: profiles.bank_account_name,
        bank_account_number: profiles.bank_account_number,
        bank_routing_number: profiles.bank_routing_number,
        bank_swift_code: profiles.bank_swift_code,
      })
      .from(profiles)
      .where(eq(profiles.id, user.id))
      .limit(1),
  ])

  // Match clients by email first, then by name or company name
  const clientsByEmail = new Map<string, string>()
  const clientsByName = new Map<string, string>()
  for (const client of userClients) {
    if (client.email && !clientsByEmail.has(key(client.email))) clientsByEmail.set(key(client.email), client.id)
    for (const name of [client.name, client.company_name]) {
      if (name && !clientsByName.has(key(name))) clientsByName.set(key(name), client.id)
    }
  }

  // Imported invoices carry the user's payment details, like a new invoice does
  const paymentMethods: string[] = []
  if (profile?.upi_id) paymentMethods.push("upi")
  if (profile?.paypal_email) paymentMethods.push("paypal")
  if (profile?.bank_name || profile?.bank_account_number) paymentMethods.push("bank")
  const paymentDetails = {
    payment_methods: paymentMethods,
    payment_method_type: paymentMethods[0] ?? null,
    upi_id: profile?.upi_id ?? null,
    paypal_email: profile?.paypal_email ?? null,
    bank_name: profile?.bank_name ?? null,
    bank_account_name: profile?.bank_account_name ?? null,
    bank_account_number: profile?.bank_account_number ?? null,
    bank_routing_number: profile?.bank_routing_number ?? null,
    bank_swift_code: profile?.bank_swift_code ?? null,
  }

  const taken = new Set(existingRows.map((r) => r.number))
  const today = toISODate(startOfToday())
  const skipped: { number: string; reason: string }[] = []
  const newClients: (typeof clients.$inferInsert)[] = []
  const documentRows: (typeof documents.$inferInsert)[] = []
  const itemRows: (typeof lineItems.$inferInsert)[] = []
  const paymentRows: (typeof paymentRecords.$inferInsert)[] = []

  for (const invoice of invoices) {
    if (taken.has(invoice.number)) {
      skipped.push({ number: invoice.number, reason: "An invoice with this number already exists" })
      continue
    }

    const totals = computeImportTotals(invoice.line_items, invoice.total)
    // Every stored amount must fit numeric(12, 2), not just the grand total
    const outOfRange =
      totals.grandTotal <= 0 ||
      [totals.grandTotal, totals.subtotal, totals.taxTotal, ...totals.lines.map((l) => l.line_total)].some((v) => v > MAX_AMOUNT)
    if (outOfRange) {
      skipped.push({ number: invoice.number, reason: "Invoice total is out of range" })
      continue
    }
    const paid = Math.min(totals.grandTotal, roundMoney(invoice.amount_paid))
    if (roundMoney(totals.grandTotal - paid) <= 0) {
      skipped.push({ number: invoice.number, reason: "Already paid in full" })
      continue
    }
    taken.add(invoice.number)

    const { client } = invoice
    let clientId = (client.email && clientsByEmail.get(key(client.email))) || clientsByName.get(key(client.name)) || null
    if (!clientId && createClients) {
      clientId = crypto.randomUUID()
      newClients.push({
        id: clientId,
        user_id: user.id,
        name: client.name,
        email: client.email,
        phone: client.phone,
        address: client.address,
        gst_id: client.gst_id,
      })
      if (client.email) clientsByEmail.set(key(client.email), clientId)
      clientsByName.set(key(client.name), clientId)
    }

    const documentId = crypto.randomUUID()
    documentRows.push({
      id: documentId,
      user_id: user.id,
      type: "invoice",
      number: invoice.number,
      issue_date: invoice.issue_date,
      due_date: invoice.due_date,
      status: importedStatus(invoice.due_date, today),
      currency: invoice.currency,
      client_id: clientId,
      client_name: client.name,
      client_email: client.email,
      client_address: client.address,
      client_gst_id: client.gst_id,
      subtotal: totals.subtotal,
      tax_total: totals.taxTotal,
      discount_type: totals.discount > 0 ? "fixed" : null,
      discount_value: totals.discount,
      grand_total: totals.grandTotal,
      include_tax: totals.includeTax,
      amount_paid: paid,
      notes: invoice.notes,
      ...paymentDetails,
    })
    totals.lines.forEach((item, index) =>
      itemRows.push({
        document_id: documentId,
        name: item.name,
        description: item.description,
        quantity: item.quantity,
        rate: item.rate,
        tax_percent: item.tax_percent,
        line_total: item.line_total,
        sort_order: index,
      })
    )
    // What the client already paid on the old platform, so the balance due carries over.
    // Its real date isn't in the export; the issue date keeps it out of this month's collections.
    if (paid > 0) {
      paymentRows.push({
        user_id: user.id,
        document_id: documentId,
        amount: paid,
        paid_at: `${invoice.issue_date}T00:00:00.000Z`,
        method: "Before import",
        notes: "Paid before this invoice was imported from another app",
      })
    }
  }

  if (documentRows.length > 0) {
    const writes = [
      ...(newClients.length ? [db.insert(clients).values(newClients)] : []),
      db.insert(documents).values(documentRows),
      db.insert(lineItems).values(itemRows),
      ...(paymentRows.length ? [db.insert(paymentRecords).values(paymentRows)] : []),
    ]
    await db.batch(writes as [(typeof writes)[number], ...(typeof writes)[number][]])
  }

  revalidatePath("/dashboard")
  revalidatePath("/dashboard/invoices")
  if (newClients.length) revalidatePath("/dashboard/clients")

  return { imported: documentRows.length, clientsCreated: newClients.length, skipped }
}
