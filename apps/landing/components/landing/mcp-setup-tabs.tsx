"use client"

import { useId, useRef, useState, type KeyboardEvent } from "react"
import { cn } from "@infinity/ui/lib/utils"
import type { McpClient } from "@/lib/mcp"

/** One-line setup steps per AI app, switched with tabs. The full guide spells each step out. */
export function McpSetupTabs({ clients, className }: { clients: McpClient[]; className?: string }) {
  const [active, setActive] = useState(clients[0].id)
  const baseId = useId()
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({})
  const current = clients.find((client) => client.id === active) ?? clients[0]

  // Arrow keys move between tabs, as people expect of a tab list
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = clients.findIndex((client) => client.id === active)
    const next =
      event.key === "ArrowRight"
        ? (index + 1) % clients.length
        : event.key === "ArrowLeft"
          ? (index - 1 + clients.length) % clients.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? clients.length - 1
              : -1
    if (next === -1) return
    event.preventDefault()
    setActive(clients[next].id)
    tabs.current[clients[next].id]?.focus()
  }

  return (
    <div className={className}>
      <div
        role="tablist"
        aria-label="Choose your AI app"
        onKeyDown={onKeyDown}
        className="inline-flex max-w-full gap-1 rounded-full bg-muted p-1 ring-1 ring-border/60"
      >
        {clients.map((client) => {
          const selected = client.id === current.id
          return (
            <button
              key={client.id}
              ref={(element) => {
                tabs.current[client.id] = element
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${client.id}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(client.id)}
              className={cn(
                "h-8 rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                selected ? "bg-card text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.08)]" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {client.name}
            </button>
          )
        })}
      </div>

      <div role="tabpanel" id={`${baseId}-panel`} aria-labelledby={`${baseId}-tab-${current.id}`} className="mt-5">
        <ol className="space-y-3">
          {current.steps.map((step, i) => (
            <li key={step.title} className="flex gap-3 text-sm font-medium">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-muted text-xs text-muted-foreground tabular-nums ring-1 ring-border/60">
                {i + 1}
              </span>
              <span className="pt-0.5 text-pretty">{step.title}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-xs text-pretty text-muted-foreground">{current.availability}</p>
      </div>
    </div>
  )
}
