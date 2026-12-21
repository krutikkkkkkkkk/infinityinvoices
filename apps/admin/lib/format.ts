export function formatDate(date: string | null | undefined) {
  if (!date) return "—"
  return new Date(date).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })
}

export function formatMoney(amount: number | string | null | undefined, currency = "USD") {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency || "USD",
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0)
}

const INDIAN_GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/
// EU member states (Greece uses EL), the UK and Northern Ireland (XI)
const VAT_PREFIX =
  /^(AT|BE|BG|CY|CZ|DE|DK|EE|EL|ES|FI|FR|GB|HR|HU|IE|IT|LT|LU|LV|MT|NL|PL|PT|RO|SE|SI|SK|XI)[A-Z\d]{2,13}$/

const LABEL_BY_CURRENCY: Record<string, string> = {
  INR: "GSTIN",
  EUR: "VAT number",
  GBP: "VAT number",
  AUD: "ABN",
  NZD: "GST number",
  SGD: "GST reg. no.",
  CAD: "GST/HST number",
}

/**
 * Profiles store one tax ID (gst_id) with no country, so name it from the ID's own
 * format first, then from the default currency: an Irish VAT number isn't a "GST ID".
 */
export function taxIdLabel(taxId: string | null | undefined, currency: string | null | undefined) {
  const id = (taxId ?? "").replace(/[\s.-]/g, "").toUpperCase()
  if (INDIAN_GSTIN.test(id)) return "GSTIN"
  if (VAT_PREFIX.test(id)) return "VAT number"
  return LABEL_BY_CURRENCY[(currency ?? "").toUpperCase()] ?? "Tax ID"
}

export function monthKey(date: string | Date) {
  return new Date(date).toLocaleDateString("en-US", { month: "short", year: "2-digit" })
}

/** Labels for the last `count` months, oldest first. */
export function lastMonths(count: number) {
  const months: string[] = []
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date()
    d.setDate(1)
    d.setMonth(d.getMonth() - i)
    months.push(monthKey(d))
  }
  return months
}
