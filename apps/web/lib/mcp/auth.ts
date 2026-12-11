import "server-only"

import { createMcpAuth, type McpAuth } from "@neon/oauth/mcp"
import { authUsers, db, eq, profiles } from "@infinity/db"
import { getSiteUrl } from "@/lib/site-url"

/**
 * Public URL of the MCP endpoint. It is also the OAuth "resource": Neon Auth stamps it into each
 * access token as `aud`, so it must equal the MCP server URL configured on the branch
 * (`neon neon-auth config oauth-server update --mcp-resource ...`), character for character.
 */
export function getMcpResourceUrl(): string {
  return `${getSiteUrl()}/mcp`
}

/**
 * The MCP server is off until MCP_ENABLED=true: it needs the OAuth server switched on for the Neon
 * Auth branch first (see MCP_SETUP.md), and until then nobody could sign in to it.
 */
export function isMcpEnabled(): boolean {
  return process.env.MCP_ENABLED === "true"
}

let instance: McpAuth | undefined

/**
 * Verifies access tokens issued by this branch's Neon Auth for the MCP endpoint (signature, `iss`
 * and `aud`) and serves the metadata MCP clients use to find the authorization server.
 * Returns null when the MCP server is off or Neon Auth isn't configured: routes then answer 404.
 */
export function getMcpAuth(): McpAuth | null {
  const baseUrl = process.env.NEON_AUTH_BASE_URL ?? process.env.STORAGE_NEON_AUTH_BASE_URL
  if (!isMcpEnabled() || !baseUrl) return null
  instance ??= createMcpAuth({ baseUrl, resource: getMcpResourceUrl() })
  return instance
}

export interface McpUser {
  id: string
  email: string
  name: string | null
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * The account behind a verified token's `sub`, or null if it no longer exists or is banned (a
 * refresh token can outlive both). Also creates the profile row the dashboard would create on the
 * user's first visit, so tools can rely on it.
 */
export async function loadMcpUser(sub: string): Promise<McpUser | null> {
  if (!UUID_REGEX.test(sub)) return null

  const [user] = await db
    .select({ id: authUsers.id, email: authUsers.email, name: authUsers.name, banned: authUsers.banned })
    .from(authUsers)
    .where(eq(authUsers.id, sub))
    .limit(1)
  if (!user || user.banned) return null

  await db
    .insert(profiles)
    .values({ id: user.id, email: user.email, full_name: user.name })
    .onConflictDoNothing({ target: profiles.id })

  return { id: user.id, email: user.email, name: user.name || null }
}
