// Small RFC 4180 CSV parser shared by client and server code (no dependencies).
// Handles quoted fields, escaped quotes (""), newlines inside quotes, CRLF, a UTF-8 BOM, and
// comma / semicolon / tab delimiters (Excel uses ";" in locales with a decimal comma).

export type CsvTable = { headers: string[]; rows: string[][] }

const DELIMITERS = [",", ";", "\t"] as const

/** The delimiter that appears most often outside quotes on the first line. */
function detectDelimiter(text: string) {
  let inQuotes = false
  const counts: Record<string, number> = { ",": 0, ";": 0, "\t": 0 }
  for (const char of text) {
    if (char === '"') inQuotes = !inQuotes
    else if (!inQuotes && (char === "\n" || char === "\r")) break
    else if (!inQuotes && char in counts) counts[char]++
  }
  return DELIMITERS.reduce((best, d) => (counts[d] > counts[best] ? d : best), ",")
}

export function parseCsv(input: string): CsvTable {
  const text = input.replace(/^﻿/, "")
  const delimiter = detectDelimiter(text)
  const records: string[][] = []
  let record: string[] = []
  let field = ""
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += char
      }
    } else if (char === '"' && field === "") {
      inQuotes = true
    } else if (char === delimiter) {
      record.push(field)
      field = ""
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++
      record.push(field)
      records.push(record)
      record = []
      field = ""
    } else {
      field += char
    }
  }
  if (field !== "" || record.length > 0) {
    record.push(field)
    records.push(record)
  }

  // Blank lines (every cell empty) carry nothing; drop them, including trailing ones
  const nonEmpty = records.filter((r) => r.some((cell) => cell.trim() !== ""))
  const [headerRow = [], ...rows] = nonEmpty
  const headers = headerRow.map((h, i) => h.trim() || `Column ${i + 1}`)
  return { headers, rows: rows.map((r) => headers.map((_, i) => (r[i] ?? "").trim())) }
}

/** Quotes a value for a CSV cell when it needs it. */
export function csvCell(value: string) {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}
