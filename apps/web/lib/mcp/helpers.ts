import "server-only"

import { z } from "zod"
import type { CallToolResult, ToolAnnotations } from "@modelcontextprotocol/sdk/types.js"
import { getInvoiceBalance } from "@/lib/invoice-balance"
import { plainMessage, UserError } from "@/lib/services/errors"
import { getSiteUrl } from "@/lib/site-url"
import { CURRENCIES } from "@/lib/types"

export const ok = (data: unknown): CallToolResult => ({
  content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
})

/** A failed tool call the assistant can read and act on (limit reached, not found, bad input). */
export const fail = (message: string): CallToolResult => ({
  content: [{ type: "text", text: plainMessage(message) }],
  isError: true,
})

/**
 * Runs a tool handler. Messages written for the user (UserError) are passed on; anything else is
 * logged and replaced, so database and provider errors never reach the client.
 */
export function guarded<Args>(name: string, handler: (args: Args) => Promise<CallToolResult>) {
  return async (args: Args): Promise<CallToolResult> => {
    try {
      return await handler(args)
    } catch (error) {
      if (error instanceof UserError) return fail(error.message)
      console.error(`[mcp] ${name} failed:`, error)
      return fail("Something went wrong on our side. Nothing may have been saved: check the current state before retrying.")
    }
  }
}

// --- Tool annotations ---

export const READ: ToolAnnotations = { readOnlyHint: true, openWorldHint: false }
/** Adds a record; existing data is untouched. */
export const CREATE: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
/** Overwrites existing data. */
export const UPDATE: ToolAnnotations = { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false }
/** Sends an email to someone outside the account: it cannot be taken back. */
export const SEND: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }

// --- Input fields ---

export const uuid = (what: string) => z.string().uuid().describe(what)

export const text = (max: number) => z.string().trim().max(max)

/** A real calendar date, YYYY-MM-DD. */
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`)
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  }, "Not a real calendar date")

const CURRENCY_CODES = CURRENCIES.map((c) => c.value) as [string, ...string[]]
export const currency = z.enum(CURRENCY_CODES)

// The money columns are numeric(12,2): keep every amount well inside that.
export const MAX_AMOUNT = 9_999_999_999.99
export const amount = z.number().finite().positive().max(MAX_AMOUNT)

/** Escapes a search term for use inside an ILIKE pattern. */
export const likePattern = (term: string) => `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`

// --- Output shapes ---

export const documentUrl = (id: string) => `${getSiteUrl()}/dashboard/documents/${id}`

type SummaryRow = {
  id: string
  type: string
  number: string
  status: string
  client_id: string | null
  client_name: string | null
  issue_date: string
  due_date: string | null
  currency: string
  grand_total: number
  amount_paid: number
  credit_total: number
}

/** The fields an assistant needs to talk about a document without loading all of it. */
export function documentSummary(row: SummaryRow) {
  const summary = {
    id: row.id,
    type: row.type,
    number: row.number,
    status: row.status,
    client_id: row.client_id,
    client_name: row.client_name,
    issue_date: row.issue_date,
    due_date: row.due_date,
    currency: row.currency,
    grand_total: row.grand_total,
    url: documentUrl(row.id),
  }
  if (row.type !== "invoice") return summary
  const balance = getInvoiceBalance(row)
  return { ...summary, amount_paid: balance.paid, credit_total: balance.credited, balance_due: balance.remaining }
}
