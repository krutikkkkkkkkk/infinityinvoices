import { createMetadataHandlers } from "@neon/oauth/mcp/next"
import { getMcpAuth } from "@/lib/mcp/auth"

// OAuth protected-resource metadata (RFC 9728) for the MCP endpoint, at
// /.well-known/oauth-protected-resource and /.well-known/oauth-protected-resource/mcp.
// It tells an MCP client which authorization server (this branch's Neon Auth) signs users in.
// Public by design: it holds no secrets.

export const dynamic = "force-dynamic"

// While the MCP server is switched off (MCP_ENABLED) there is nothing to describe
const notFound = () => Response.json({ error: "Not found" }, { status: 404 })

export function GET(request: Request) {
  const auth = getMcpAuth()
  return auth ? createMetadataHandlers(auth).GET(request) : notFound()
}

export function OPTIONS(request: Request) {
  const auth = getMcpAuth()
  return auth ? createMetadataHandlers(auth).OPTIONS(request) : notFound()
}
