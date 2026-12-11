"use client"

import Link from "next/link"
import { useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { AiChat02Icon, Cancel01Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { MCP_BANNER_COOKIE, MCP_SETTINGS_HREF } from "@/lib/mcp/dashboard-links"

// Dismissible pointer to the AI assistants card in Settings, shown on the dashboard home.
// Dismissal is stored in a cookie so the server can skip rendering it next time.
export function McpBanner() {
  const [dismissed, setDismissed] = useState(false)

  if (dismissed) return null

  const dismiss = () => {
    setDismissed(true)
    document.cookie = `${MCP_BANNER_COOKIE}=1; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`
  }

  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 sm:gap-4">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted" aria-hidden="true">
        <HugeiconsIcon icon={AiChat02Icon} size={18} />
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug font-medium">Invoice from your AI assistant</p>
        <p className="mt-0.5 text-xs text-pretty text-muted-foreground">
          Connect an assistant that supports MCP, then ask it to draft invoices, record payments or chase overdue ones.
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button size="sm" asChild>
          <Link href={MCP_SETTINGS_HREF}>Connect</Link>
        </Button>
        <button
          type="button"
          onClick={dismiss}
          className="rounded p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          aria-label="Dismiss AI assistant banner"
        >
          <HugeiconsIcon icon={Cancel01Icon} size={14} />
        </button>
      </div>
    </div>
  )
}
