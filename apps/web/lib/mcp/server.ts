import "server-only"

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import type { McpUser } from "@/lib/mcp/auth"
import { registerAccountTools } from "@/lib/mcp/tools/account"
import { registerClientTools } from "@/lib/mcp/tools/clients"
import { registerDocumentTools } from "@/lib/mcp/tools/documents"
import { registerPaymentTools } from "@/lib/mcp/tools/payments"

const INSTRUCTIONS = `Infinity Invoices: the signed-in user's invoicing account (invoices, quotations, clients, products, payments).

- Every tool acts on the signed-in user's own account only.
- Amounts are plain numbers in the document's currency (1500.5, not "1,500.50" and not paise or cents). Totals in different currencies are never added together.
- Dates are YYYY-MM-DD.
- New documents are drafts. Nothing reaches a client until send_document_email or send_payment_reminder is called: both send real email, so confirm the document and recipient with the user first.
- Look up ids with list_clients, list_products and list_documents rather than guessing them.
- Plan limits apply (get_account shows them). When a tool reports a limit or a Pro-only feature, tell the user; they can upgrade from the Plan page in the dashboard.
- Deleting documents or clients, refunds, recurring invoices and billing are done in the dashboard, not here.`

/**
 * The MCP server for one request, with every tool bound to `user`.
 *
 * `user` comes from the verified access token (see app/mcp/route.ts). Tools never take a user id as
 * input: the database has no row-level security, so each query is scoped to this user in code.
 */
export function createMcpServer(user: McpUser): McpServer {
  const server = new McpServer({ name: "infinity-invoices", title: "Infinity Invoices", version: "1.0.0" }, { instructions: INSTRUCTIONS })

  registerAccountTools(server, user)
  registerClientTools(server, user)
  registerDocumentTools(server, user)
  registerPaymentTools(server, user)

  return server
}
