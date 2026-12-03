// Turning another platform's CSV export into pending invoices. Shared by the import wizard (preview)
// and the server action (which re-validates and recomputes everything), so no server-only imports.

import { roundMoney } from "@/lib/invoice-balance"
import { CURRENCIES, type Currency } from "@/lib/types"
import type { CsvTable } from "@/lib/import/csv"

/** Invoices sent to the server per request; keeps each request small and each batch atomic. */
export const IMPORT_CHUNK_SIZE = 50
/** Upper bound for one file, so a huge export can't freeze the browser or flood the database. */
export const MAX_IMPORT_INVOICES = 2000
export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024
export const MAX_LINE_ITEMS = 200
/** numeric(12, 2) holds values below this. */
export const MAX_AMOUNT = 9_999_999_999

export const LIMITS = {
  number: 60,
  clientName: 200,
  email: 254,
  address: 1000,
  gstId: 50,
  phone: 50,
  itemName: 500,
  itemDescription: 2000,
  notes: 5000,
} as const

export const EMAIL_PATTERN = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/
export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

// ---------------------------------------------------------------------------------------------
// Fields and column auto-detection
// ---------------------------------------------------------------------------------------------

export type ImportFieldKey =
  | "number"
  | "issue_date"
  | "due_date"
  | "client_name"
  | "client_email"
  | "client_phone"
  | "client_address"
  | "client_gst_id"
  | "currency"
  | "total"
  | "balance_due"
  | "amount_paid"
  | "status"
  | "item_name"
  | "item_description"
  | "item_quantity"
  | "item_rate"
  | "item_amount"
  | "item_tax_percent"
  | "notes"

export interface ImportField {
  key: ImportFieldKey
  label: string
  group: "Invoice" | "Client" | "Amounts" | "Line items"
  required?: boolean
  hint?: string
  /** Header names (normalised: lowercase letters and digits only) that map to this field. */
  synonyms: string[]
}

export const IMPORT_FIELDS: ImportField[] = [
  { key: "number", label: "Invoice number", group: "Invoice", required: true, synonyms: ["invoicenumber", "invoiceno", "invoicenum", "invoice", "invoiceid", "num", "number", "no", "billnumber", "billno", "documentnumber", "docno", "vchno", "vouchernumber", "voucherno", "reference"] },
  { key: "issue_date", label: "Issue date", group: "Invoice", required: true, synonyms: ["invoicedate", "date", "issuedate", "dateissued", "issued", "billdate", "documentdate", "txndate", "transactiondate", "createddate", "invoicedon"] },
  { key: "due_date", label: "Due date", group: "Invoice", hint: "Invoices past this date are imported as overdue", synonyms: ["duedate", "paymentduedate", "dueon", "due", "datedue", "paymentdue"] },
  { key: "status", label: "Status", group: "Invoice", hint: "Rows marked paid, void, cancelled or draft are skipped", synonyms: ["status", "invoicestatus", "paymentstatus"] },
  { key: "currency", label: "Currency", group: "Invoice", synonyms: ["currency", "currencycode", "curr", "invoicecurrency"] },
  { key: "notes", label: "Notes", group: "Invoice", synonyms: ["notes", "customernotes", "clientnotes", "memo", "message", "remarks", "narration"] },

  { key: "client_name", label: "Client name", group: "Client", required: true, synonyms: ["customername", "clientname", "customer", "client", "billto", "billtoname", "partyname", "party", "displayname", "customerdisplayname", "buyer", "buyername", "contactname", "companyname", "name", "ledgername"] },
  { key: "client_email", label: "Client email", group: "Client", synonyms: ["email", "customeremail", "clientemail", "emailid", "emailaddress", "billingemail", "contactemail"] },
  { key: "client_phone", label: "Client phone", group: "Client", synonyms: ["phone", "mobile", "phonenumber", "mobilenumber", "contactnumber", "customerphone", "mobilephone", "clientphone"] },
  { key: "client_address", label: "Client address", group: "Client", synonyms: ["address", "billingaddress", "customeraddress", "clientaddress", "billtoaddress", "billingstreet", "billingaddress1"] },
  { key: "client_gst_id", label: "Client GSTIN / tax ID", group: "Client", synonyms: ["gstin", "gstno", "gstnumber", "customergstin", "customergstnumber", "gstinuin", "partygstin", "gstidentificationnumber", "taxid", "taxnumber", "vatnumber", "vatno", "vatid", "abn", "ein"] },

  { key: "total", label: "Invoice total", group: "Amounts", hint: "Grand total including tax", synonyms: ["total", "invoicetotal", "totalamount", "grandtotal", "invoiceamount", "amount", "invoicevalue", "billamount", "nettotal", "totalbcy", "totalfcy", "amountincltax"] },
  { key: "balance_due", label: "Balance due", group: "Amounts", hint: "What the client still owes. Fully paid rows are skipped", synonyms: ["balance", "balancedue", "amountdue", "openbalance", "outstanding", "outstandingamount", "dueamount", "pendingamount", "unpaidamount", "remaining", "balanceamount", "balancebcy", "balancefcy", "pending"] },
  { key: "amount_paid", label: "Amount paid", group: "Amounts", hint: "Used when there's no balance column", synonyms: ["amountpaid", "paid", "paidamount", "paymentmade", "paymentsreceived", "paymentreceived", "received", "receivedamount", "totalpaid"] },

  { key: "item_name", label: "Item name", group: "Line items", hint: "Map the item columns if your export has one row per line item", synonyms: ["itemname", "item", "product", "productname", "productservice", "service", "servicename", "lineitem", "particulars", "stockitem"] },
  { key: "item_description", label: "Item description", group: "Line items", synonyms: ["itemdescription", "description", "itemdesc", "linedescription", "productdescription", "details"] },
  { key: "item_quantity", label: "Quantity", group: "Line items", synonyms: ["quantity", "qty", "itemquantity", "units", "hours"] },
  { key: "item_rate", label: "Unit price", group: "Line items", synonyms: ["rate", "itemprice", "price", "unitprice", "itemrate", "unitcost", "priceperunit", "salesprice"] },
  { key: "item_amount", label: "Line amount (before tax)", group: "Line items", hint: "Used when there's no unit price", synonyms: ["itemtotal", "linetotal", "lineamount", "itemamount", "taxableamount", "taxablevalue", "subtotal"] },
  { key: "item_tax_percent", label: "Tax %", group: "Line items", synonyms: ["taxpercent", "taxpercentage", "taxrate", "gstrate", "gstpercent", "gstpercentage", "itemtax", "itemtaxpercent", "itemtaxrate", "vatrate", "vatpercent"] },
]

const ITEM_KEYS: ImportFieldKey[] = ["item_name", "item_description", "item_rate", "item_amount"]

/** Column index per field. A field that's absent isn't mapped. */
export type ColumnMapping = Partial<Record<ImportFieldKey, number>>

const normaliseHeader = (header: string) => header.toLowerCase().replace(/[^a-z0-9]/g, "")

/** Maps each field to the first unused header whose name is one of its synonyms. */
export function detectMapping(headers: string[]): ColumnMapping {
  const normalised = headers.map(normaliseHeader)
  const used = new Set<number>()
  const mapping: ColumnMapping = {}
  for (const field of IMPORT_FIELDS) {
    // Earlier synonyms are stronger: "invoicenumber" beats "number" when both columns exist
    for (const synonym of field.synonyms) {
      const index = normalised.findIndex((h, i) => h === synonym && !used.has(i))
      if (index !== -1) {
        mapping[field.key] = index
        used.add(index)
        break
      }
    }
  }
  return mapping
}

/** Problems with the mapping that stop the import, e.g. no invoice number column. */
export function mappingErrors(mapping: ColumnMapping): string[] {
  const errors = IMPORT_FIELDS.filter((f) => f.required && mapping[f.key] === undefined).map(
    (f) => `Choose the column for “${f.label}”.`
  )
  const hasAmount = ["total", "balance_due", "item_rate", "item_amount"].some((k) => mapping[k as ImportFieldKey] !== undefined)
  if (!hasAmount) errors.push("Choose a column for the invoice total, balance due, or line item prices.")
  return errors
}

// ---------------------------------------------------------------------------------------------
// Value parsing
// ---------------------------------------------------------------------------------------------

/**
 * Reads an amount as exported by accounting tools: "₹1,23,456.00", "$1,234.56", "Rs. 500",
 * "1.234,56 €", "(250.00)" (negative), "INR 1000". Returns null when there's no number.
 */
export function parseMoney(value: string | undefined): number | null {
  let v = (value ?? "").trim()
  if (!v) return null
  let negative = false
  if (/^\(.*\)$/.test(v)) {
    negative = true
    v = v.slice(1, -1)
  }
  // Currency words and abbreviations ("Rs.", "INR", "USD") first, so their dots aren't read as decimals
  v = v.replace(/[A-Za-z]+\.?/g, "").replace(/[^\d.,-]/g, "")
  if (v.includes("-")) {
    negative = !negative
    v = v.replace(/-/g, "")
  }
  if (!/\d/.test(v)) return null

  const lastDot = v.lastIndexOf(".")
  const lastComma = v.lastIndexOf(",")
  if (lastDot !== -1 && lastComma !== -1) {
    // Whichever separator comes last is the decimal point
    v = lastComma > lastDot ? v.replace(/\./g, "").replace(",", ".") : v.replace(/,/g, "")
  } else if (lastComma !== -1) {
    // "12,5" / "12,50" use a decimal comma; "1,234" and "1,23,456" are thousands
    v = /^\d+,\d{1,2}$/.test(v) ? v.replace(",", ".") : v.replace(/,/g, "")
  } else if ((v.match(/\./g) ?? []).length > 1) {
    v = v.replace(/\./g, "")
  }
  const n = Number(v)
  if (!Number.isFinite(n)) return null
  return negative ? -n : n
}

/** "18%", "18", "18.00 %" → 18. */
export function parsePercent(value: string | undefined): number | null {
  const n = parseMoney((value ?? "").replace("%", ""))
  return n === null ? null : n
}

/** Day-first (03/11/2026 = 3 Nov) or month-first (11/03/2026 = 3 Nov) for numeric dates. */
export type DateOrder = "dmy" | "mdy"

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
}

function isoDate(year: number, month: number, day: number): string | null {
  if (year < 1900 || year > 2200) return null
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

const fullYear = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y))
const monthNumber = (name: string) => MONTHS[name.slice(0, 3).toLowerCase()] ?? 0

const NUMERIC_DATE = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:[ T].*)?$/

/**
 * Reads a date in the formats accounting exports use: 2026-11-03, 03/11/2026, 11/03/26,
 * 03-Nov-2026, 3 November 2026, Nov 3, 2026 (time parts are ignored). Returns YYYY-MM-DD or null.
 */
export function parseDate(value: string | undefined, order: DateOrder): string | null {
  const v = (value ?? "").trim()
  if (!v) return null

  let m = v.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T].*)?$/)
  if (m) return isoDate(Number(m[1]), Number(m[2]), Number(m[3]))

  m = v.match(NUMERIC_DATE)
  if (m) {
    const [a, b, year] = [Number(m[1]), Number(m[2]), fullYear(m[3])]
    return order === "mdy" ? isoDate(year, a, b) : isoDate(year, b, a)
  }

  m = v.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s\-/.]+([A-Za-z]{3,})\.?[\s\-/.,]+(\d{2}|\d{4})$/)
  if (m) return isoDate(fullYear(m[3]), monthNumber(m[2]), Number(m[1]))

  m = v.match(/^([A-Za-z]{3,})\.?[\s\-/.]+(\d{1,2})(?:st|nd|rd|th)?,?[\s\-/.]+(\d{2}|\d{4})$/)
  if (m) return isoDate(fullYear(m[3]), monthNumber(m[1]), Number(m[2]))

  return null
}

/**
 * Works out day-first vs month-first from the numeric dates in a file: a first part above 12 can
 * only be a day, a second part above 12 only a day in month-first order. null when every date fits both.
 */
export function detectDateOrder(values: string[]): DateOrder | null {
  let dayFirst = false
  let monthFirst = false
  for (const value of values) {
    const m = value.trim().match(NUMERIC_DATE)
    if (!m) continue
    if (Number(m[1]) > 12) dayFirst = true
    if (Number(m[2]) > 12) monthFirst = true
  }
  if (dayFirst && !monthFirst) return "dmy"
  if (monthFirst && !dayFirst) return "mdy"
  return null
}

/** "INR", "inr", "₹", "Rs", "$" (only when the symbol isn't shared) → a supported currency. */
export function parseCurrency(value: string | undefined): Currency | null {
  const v = (value ?? "").trim()
  if (!v) return null
  const code = v.toUpperCase().replace(/[^A-Z]/g, "")
  const byCode = CURRENCIES.find((c) => c.value === code)
  if (byCode) return byCode.value
  if (code === "RS" || code === "RUPEE" || code === "RUPEES") return "INR"
  const bySymbol = CURRENCIES.filter((c) => c.symbol === v)
  return bySymbol.length === 1 ? bySymbol[0].value : null
}

/** First valid address in a cell that may hold several ("a@x.com; b@y.com"). */
export function parseEmail(value: string | undefined): string | null {
  const found = (value ?? "").split(/[\s,;]+/).find((part) => EMAIL_PATTERN.test(part))
  return found && found.length <= LIMITS.email ? found.toLowerCase() : null
}

/** Statuses that mean there's nothing left to collect, or the invoice was never issued. */
const SKIPPED_STATUSES = new Set([
  "paid", "fullypaid", "closed", "void", "voided", "cancelled", "canceled", "draft", "writtenoff",
  "writeoff", "refunded", "deleted", "rejected",
])

// ---------------------------------------------------------------------------------------------
// Totals (same maths as the document form, plus reconciling to the source total)
// ---------------------------------------------------------------------------------------------

export interface ImportLineItem {
  name: string
  description: string | null
  quantity: number
  rate: number
  tax_percent: number
}

export const ADJUSTMENT_LINE_NAME = "Other charges"

/**
 * Totals for an imported invoice. When the source's grand total is known, the invoice is made to
 * match it exactly, because the balance the client owes depends on it: a shortfall (discounts,
 * negative lines) becomes a fixed discount, an excess (shipping, rounding) an "Other charges" line.
 */
export function computeImportTotals(items: ImportLineItem[], sourceTotal: number | null) {
  const lines = items.map((item) => ({ ...item }))
  const sumOf = (fn: (item: ImportLineItem) => number) => roundMoney(lines.reduce((sum, item) => sum + fn(item), 0))
  const netOf = (item: ImportLineItem) => item.quantity * item.rate
  const taxOf = (item: ImportLineItem) => (item.quantity * item.rate * item.tax_percent) / 100

  let discount = 0
  if (sourceTotal !== null) {
    const diff = roundMoney(sourceTotal - roundMoney(sumOf(netOf) + sumOf(taxOf)))
    if (diff < 0) discount = -diff
    else if (diff > 0) lines.push({ name: ADJUSTMENT_LINE_NAME, description: null, quantity: 1, rate: diff, tax_percent: 0 })
  }

  const subtotal = sumOf(netOf)
  const taxTotal = sumOf(taxOf)
  return {
    lines: lines.map((item) => ({ ...item, line_total: roundMoney(netOf(item) + taxOf(item)) })),
    subtotal,
    taxTotal,
    discount: roundMoney(discount),
    grandTotal: roundMoney(subtotal + taxTotal - discount),
    includeTax: lines.some((item) => item.tax_percent > 0),
  }
}

// ---------------------------------------------------------------------------------------------
// Building invoices from rows
// ---------------------------------------------------------------------------------------------

/** What the wizard sends to the server for each invoice. */
export interface ImportInvoice {
  number: string
  issue_date: string
  due_date: string | null
  currency: Currency
  client: {
    name: string
    email: string | null
    phone: string | null
    address: string | null
    gst_id: string | null
  }
  line_items: ImportLineItem[]
  /** Grand total on the source invoice; null to use the line items' total. */
  total: number | null
  amount_paid: number
  notes: string | null
}

export interface PreviewInvoice extends ImportInvoice {
  /** 1-based line in the file (header = line 1) of the invoice's first row. */
  line: number
  grandTotal: number
  balance: number
}

export interface SkippedRow {
  line: number
  number: string
  reason: string
}

export interface ImportPreview {
  invoices: PreviewInvoice[]
  skipped: SkippedRow[]
}

const clip = (value: string, max: number) => (value.length > max ? value.slice(0, max) : value)
const orNull = (value: string, max: number) => (value ? clip(value, max) : null)

export function buildImportPreview(
  table: CsvTable,
  mapping: ColumnMapping,
  options: { dateOrder: DateOrder; defaultCurrency: Currency }
): ImportPreview {
  const cell = (row: string[], key: ImportFieldKey) => {
    const index = mapping[key]
    return index === undefined ? "" : (row[index] ?? "").trim()
  }
  const hasItems = ITEM_KEYS.some((key) => mapping[key] !== undefined)

  // Group rows by invoice number, keeping the file's order. Exports with one row per line item
  // repeat the invoice's details on every row; those are read from its first row.
  const groups = new Map<string, { line: number; rows: string[][] }>()
  const skipped: SkippedRow[] = []
  table.rows.forEach((row, index) => {
    const line = index + 2
    const number = cell(row, "number")
    if (!number) {
      skipped.push({ line, number: "", reason: "No invoice number" })
      return
    }
    const group = groups.get(number)
    if (group) group.rows.push(row)
    else groups.set(number, { line, rows: [row] })
  })

  const invoices: PreviewInvoice[] = []
  for (const [number, { line, rows }] of groups) {
    const skip = (reason: string) => skipped.push({ line, number, reason })
    const first = rows[0]

    if (number.length > LIMITS.number) {
      skip(`Invoice number is longer than ${LIMITS.number} characters`)
      continue
    }

    const status = cell(first, "status")
    if (status && SKIPPED_STATUSES.has(status.toLowerCase().replace(/[^a-z]/g, ""))) {
      skip(`Status is “${status}”`)
      continue
    }

    const clientName = cell(first, "client_name")
    if (!clientName) {
      skip("No client name")
      continue
    }

    const issueRaw = cell(first, "issue_date")
    const issueDate = parseDate(issueRaw, options.dateOrder)
    if (!issueDate) {
      skip(issueRaw ? `Couldn't read the issue date “${issueRaw}”` : "No issue date")
      continue
    }

    const dueRaw = cell(first, "due_date")
    const dueDate = parseDate(dueRaw, options.dateOrder)
    if (dueRaw && !dueDate) {
      skip(`Couldn't read the due date “${dueRaw}”`)
      continue
    }

    const currencyRaw = cell(first, "currency")
    const currency = currencyRaw ? parseCurrency(currencyRaw) : options.defaultCurrency
    if (!currency) {
      skip(`Currency “${currencyRaw}” isn't supported`)
      continue
    }

    const totalRaw = parseMoney(cell(first, "total"))
    const balanceRaw = parseMoney(cell(first, "balance_due"))
    const paidRaw = parseMoney(cell(first, "amount_paid"))

    // Line items: one per row that has an item name or an amount
    const items: ImportLineItem[] = []
    let negativeLines = 0
    if (hasItems) {
      for (const row of rows) {
        const name = cell(row, "item_name")
        const description = cell(row, "item_description")
        const quantity = parseMoney(cell(row, "item_quantity")) ?? 1
        const rate = parseMoney(cell(row, "item_rate"))
        const amount = parseMoney(cell(row, "item_amount"))
        const unitPrice = rate ?? (amount !== null && quantity !== 0 ? amount / quantity : null)
        if (!name && !description && unitPrice === null) continue
        const lineAmount = quantity * (unitPrice ?? 0)
        if (lineAmount < 0) {
          // Discount and credit lines: folded into the total below as a discount
          negativeLines = roundMoney(negativeLines + lineAmount)
          continue
        }
        if (quantity <= 0) continue
        const taxPercent = parsePercent(cell(row, "item_tax_percent"))
        items.push({
          name: clip(name || description || `As per original invoice ${number}`, LIMITS.itemName),
          description: name && description ? clip(description, LIMITS.itemDescription) : null,
          quantity: roundMoney(quantity),
          rate: roundMoney(unitPrice ?? 0),
          tax_percent: taxPercent !== null && taxPercent > 0 && taxPercent <= 100 ? roundMoney(taxPercent) : 0,
        })
      }
    }

    // The amount the source billed. Without line items, a file with only a balance column imports
    // the balance as the whole invoice.
    let total = totalRaw
    if (!items.length) {
      total = total ?? balanceRaw
      if (total === null) {
        skip("No total or line item amounts")
        continue
      }
      items.push({ name: `As per original invoice ${number}`, description: null, quantity: 1, rate: Math.max(0, roundMoney(total)), tax_percent: 0 })
    } else if (total === null && negativeLines < 0) {
      total = roundMoney(computeImportTotals(items, null).grandTotal + negativeLines)
    }

    if (items.length > MAX_LINE_ITEMS) {
      skip(`More than ${MAX_LINE_ITEMS} line items`)
      continue
    }

    const { grandTotal } = computeImportTotals(items, total === null ? null : Math.max(0, roundMoney(total)))
    if (grandTotal <= 0) {
      skip("Invoice total is zero")
      continue
    }
    if (grandTotal > MAX_AMOUNT) {
      skip("Invoice total is too large")
      continue
    }

    let paid = 0
    if (balanceRaw !== null) paid = roundMoney(grandTotal - balanceRaw)
    else if (paidRaw !== null) paid = roundMoney(paidRaw)
    paid = Math.min(grandTotal, Math.max(0, paid))
    const balance = roundMoney(grandTotal - paid)
    if (balance <= 0) {
      skip("Already paid in full")
      continue
    }

    invoices.push({
      line,
      number,
      issue_date: issueDate,
      due_date: dueDate,
      currency,
      client: {
        name: clip(clientName, LIMITS.clientName),
        email: parseEmail(cell(first, "client_email")),
        phone: orNull(cell(first, "client_phone"), LIMITS.phone),
        address: orNull(cell(first, "client_address"), LIMITS.address),
        gst_id: orNull(cell(first, "client_gst_id"), LIMITS.gstId),
      },
      line_items: items,
      total: total === null ? null : Math.max(0, roundMoney(total)),
      amount_paid: paid,
      notes: orNull(cell(first, "notes"), LIMITS.notes),
      grandTotal,
      balance,
    })
  }

  skipped.sort((a, b) => a.line - b.line)
  return { invoices, skipped }
}

/** Status an imported invoice gets: overdue once its due date has passed, otherwise sent. */
export function importedStatus(dueDate: string | null, today: string): "sent" | "overdue" {
  return dueDate && dueDate < today ? "overdue" : "sent"
}

/** A small example file users can download to see the expected layout. */
export const SAMPLE_CSV = [
  "Invoice Number,Invoice Date,Due Date,Customer Name,Customer Email,Currency,Total,Balance Due",
  "INV-1042,2026-10-01,2026-10-31,Acme Traders,accounts@acme.example,INR,59000.00,59000.00",
  "INV-1043,2026-10-15,2026-11-14,Northwind Studio,billing@northwind.example,USD,1200.00,600.00",
].join("\n")
