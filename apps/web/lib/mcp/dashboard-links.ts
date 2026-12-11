// Shared by server pages and client components, so this file must stay free of "use client"
// and "server-only".

/** Set once someone dismisses the AI assistant banner on the dashboard home. */
export const MCP_BANNER_COOKIE = "ii_mcp_banner_dismissed"

/** Where the connect card sits on the Settings page. The banner and the sidebar both link here. */
export const MCP_SETTINGS_HREF = "/dashboard/settings#ai-assistants"
