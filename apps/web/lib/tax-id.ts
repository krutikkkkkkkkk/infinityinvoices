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
 * Profiles and documents store one tax ID (gst_id) with no country, so name it from the
 * ID's own format first, then from the currency: an Irish VAT number isn't a "GSTIN".
 */
export function taxIdLabel(taxId: string | null | undefined, currency: string | null | undefined) {
  const id = (taxId ?? "").replace(/[\s.-]/g, "").toUpperCase()
  if (INDIAN_GSTIN.test(id)) return "GSTIN"
  if (VAT_PREFIX.test(id)) return "VAT number"
  return LABEL_BY_CURRENCY[(currency ?? "").toUpperCase()] ?? "Tax ID"
}
