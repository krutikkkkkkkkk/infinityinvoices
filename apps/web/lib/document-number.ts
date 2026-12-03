// Document numbering shared by server and client code (no server-only imports).

export const DEFAULT_INVOICE_PREFIX = "INV"
export const QUOTATION_PREFIX = "QUO"
export const MAX_PREFIX_LENGTH = 20
export const MAX_START_NUMBER = 99_999_999
/** Letters, digits and the separators people put in invoice numbers (INV, 2026-27/, A.B_). */
export const PREFIX_PATTERN = /^[A-Za-z0-9/_.-]*$/

/** "INV" → "INV-"; a prefix that already ends in a separator ("INV/2026/") is used as is. */
function head(prefix: string) {
  return !prefix || /[-/_.]$/.test(prefix) ? prefix : `${prefix}-`
}

/** e.g. formatDocumentNumber("INV", 7) → "INV-0007". */
export function formatDocumentNumber(prefix: string, sequence: number) {
  return head(prefix) + String(sequence).padStart(4, "0")
}

/** The sequence part of a number in this prefix's series, or null if it belongs to another series. */
export function sequenceOf(number: string, prefix: string): number | null {
  const start = head(prefix)
  if (!number.startsWith(start)) return null
  const rest = number.slice(start.length)
  return /^\d+$/.test(rest) ? Number(rest) : null
}

/**
 * Next number in the series: one past the highest existing number, but never below the user's
 * starting number. Going by the highest (not a count) means deleting a document can't cause a repeat.
 */
export function nextSequence(existing: string[], prefix: string, startNumber = 1) {
  let highest = 0
  for (const number of existing) {
    const sequence = sequenceOf(number, prefix)
    if (sequence !== null && sequence > highest) highest = sequence
  }
  return Math.max(startNumber, highest + 1)
}
