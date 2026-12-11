"use client"

import { useEffect, useState } from "react"
import { Check, Copy } from "lucide-react"
import { cn } from "@infinity/ui/lib/utils"
import { button } from "./ui"

/** A read-only value with a copy button, for things people paste elsewhere. */
export function CopyField({ label, value, className }: { label: string; value: string; className?: string }) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
    } catch {
      // Clipboard access can be refused; the value is still selectable by hand.
    }
  }

  return (
    <div className={className}>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="mt-1.5 flex items-center gap-1 rounded-full bg-background py-1 pr-1 pl-4 ring-1 ring-border">
        <code className="min-w-0 flex-1 truncate font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] text-[13px] select-all">{value}</code>
        <button type="button" onClick={copy} className={cn(button.ghost, "h-8 shrink-0 gap-1.5 px-3 text-xs")}>
          {copied ? <Check className="size-3.5 text-success" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
          <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
    </div>
  )
}
