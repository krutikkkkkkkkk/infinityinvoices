"use client"

import { CopyIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/** Where to point an AI assistant (Claude, ChatGPT, Cursor...) so it can work in this account. */
export function McpConnectCard({ url }: { url: string }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      toast.success("Address copied")
    } catch {
      toast.error("Could not copy. Select the address and copy it manually.")
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>AI assistants</CardTitle>
        <CardDescription>
          Connect an AI assistant that supports MCP, then ask it to draft invoices, record payments or chase overdue ones.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="mcp-url">Server address</Label>
          <div className="flex gap-2">
            <Input id="mcp-url" value={url} readOnly onFocus={(event) => event.target.select()} className="font-mono text-sm" />
            <Button type="button" variant="outline" onClick={copy}>
              <CopyIcon className="size-4" aria-hidden="true" />
              Copy
            </Button>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          Add this address as a custom connector (or MCP server) in your assistant. It will ask you to sign in here and
          approve access. The assistant can create and edit documents, clients and products, record payments, and on Pro
          email your clients. It can&apos;t delete anything or change your plan.
        </p>
      </CardContent>
    </Card>
  )
}
