import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js"
import { withMcpAuth } from "@neon/oauth/mcp/next"
import { getMcpAuth, loadMcpUser } from "@/lib/mcp/auth"
import { createMcpServer } from "@/lib/mcp/server"

// The MCP endpoint: lets an AI assistant the user has authorised work in their account.
//
// Access control, in order:
//  1. withMcpAuth rejects any request without a valid access token from this branch's Neon Auth
//     (signature, issuer and audience = this endpoint's URL) with a 401 that points MCP clients at
//     /.well-known/oauth-protected-resource, where they learn how to sign the user in.
//  2. loadMcpUser turns the token's `sub` into an account that still exists and isn't banned.
//  3. Every tool is bound to that user and scopes its queries to them (lib/mcp/server.ts).

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
// Emailing a document renders its PDF in headless Chromium first
export const maxDuration = 60

// Browser-based MCP clients call this cross-origin. Access is by bearer token, never by cookie, so
// any origin may call: a page can only use a token its own user gave it.
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id, Last-Event-ID",
  "Access-Control-Expose-Headers": "WWW-Authenticate, Mcp-Session-Id",
  "Access-Control-Max-Age": "86400",
}

function withCors(response: Response): Response {
  const headers = new Headers(response.headers)
  for (const [name, value] of Object.entries(CORS_HEADERS)) headers.set(name, value)
  // Responses carry one user's data
  headers.set("Cache-Control", "no-store")
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

const jsonRpcError = (status: number, message: string, headers?: HeadersInit) =>
  Response.json({ jsonrpc: "2.0", error: { code: -32000, message }, id: null }, { status, headers })

async function handle(request: Request): Promise<Response> {
  const auth = getMcpAuth()
  // Switched off (MCP_ENABLED), or no Neon Auth to verify tokens against: there is no endpoint
  if (!auth) return jsonRpcError(404, "Not found.")

  const guarded = withMcpAuth(
    auth,
    async (authedRequest, result) => {
      // Stateless: each POST is a complete exchange, so there is no stream to open or session to end
      if (authedRequest.method !== "POST") return jsonRpcError(405, "Method not allowed.", { Allow: "POST" })

      const user = await loadMcpUser(result.sub)
      if (!user) return jsonRpcError(403, "This account can't use the MCP server.")

      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        // One JSON response per request instead of an event stream: nothing here streams
        enableJsonResponse: true,
      })
      await createMcpServer(user).connect(transport)
      return transport.handleRequest(authedRequest, { authInfo: auth.toAuthInfo(result) })
    },
    { onError: (error) => console.error("[mcp] could not check the access token:", error) }
  )

  try {
    return await guarded(request, undefined)
  } catch (error) {
    console.error("[mcp] request failed:", error)
    return jsonRpcError(500, "Internal server error.")
  }
}

const route = async (request: Request) => withCors(await handle(request))

export { route as GET, route as POST, route as DELETE }

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS })
}
