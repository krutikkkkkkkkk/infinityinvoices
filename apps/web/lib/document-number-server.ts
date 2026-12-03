import "server-only"

import { and, db, documents, eq, profiles } from "@infinity/db"
import {
  DEFAULT_INVOICE_PREFIX,
  QUOTATION_PREFIX,
  formatDocumentNumber,
  nextSequence,
} from "@/lib/document-number"

/** Numbering settings for a document type: invoices follow the user's settings, quotations are fixed. */
async function numberingFor(userId: string, type: "invoice" | "quotation") {
  if (type === "quotation") return { prefix: QUOTATION_PREFIX, startNumber: 1 }
  const [settings] = await db
    .select({ prefix: profiles.invoice_prefix, startNumber: profiles.invoice_start_number })
    .from(profiles)
    .where(eq(profiles.id, userId))
    .limit(1)
  return { prefix: settings?.prefix ?? DEFAULT_INVOICE_PREFIX, startNumber: settings?.startNumber ?? 1 }
}

/** Next number for a new document, e.g. INV-0007, or INV-0101 when the user starts from 101. */
export async function getNextDocumentNumber(userId: string, type: "invoice" | "quotation") {
  const [{ prefix, startNumber }, rows] = await Promise.all([
    numberingFor(userId, type),
    db
      .select({ number: documents.number })
      .from(documents)
      .where(and(eq(documents.user_id, userId), eq(documents.type, type))),
  ])
  return formatDocumentNumber(prefix, nextSequence(rows.map((r) => r.number), prefix, startNumber))
}
