"use client"

import Link from "next/link"
import { useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowRight01Icon, Cancel01Icon, CheckmarkCircle02Icon, Rocket01Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { GettingStartedStep } from "@/lib/dashboard/getting-started"
import { GETTING_STARTED_COOKIE } from "@/lib/onboarding"
import { cn } from "@/lib/utils"

/**
 * First-run checklist on the dashboard home. Leads with the next unfinished step;
 * dismissal is stored in a cookie so the server can skip rendering it next time.
 */
export function GettingStartedCard({ steps }: { steps: GettingStartedStep[] }) {
  const [dismissed, setDismissed] = useState(false)
  const completed = steps.filter((s) => s.done).length
  const next = steps.find((s) => !s.done)

  if (dismissed || !next) return null

  const dismiss = () => {
    setDismissed(true)
    document.cookie = `${GETTING_STARTED_COOKIE}=1; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`
  }

  return (
    <Card className="gap-4">
      <CardHeader className="flex items-center gap-2.5 px-5 sm:px-6">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted ring-1 ring-border/60" aria-hidden>
          <HugeiconsIcon icon={Rocket01Icon} size={16} />
        </span>
        <div className="min-w-0 space-y-0.5">
          <CardTitle className="text-sm font-medium">Get started</CardTitle>
          <CardDescription className="text-xs">
            {completed} of {steps.length} done · a few minutes to your first invoice
          </CardDescription>
        </div>
        <CardAction className="ml-auto self-center">
          <button
            type="button"
            onClick={dismiss}
            className="rounded p-1 text-muted-foreground transition-colors hover:text-foreground"
            aria-label="Hide the getting started checklist"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={14} />
          </button>
        </CardAction>
      </CardHeader>

      <CardContent className="space-y-3 px-5 sm:px-6">
        <div
          className="grid gap-1"
          style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={steps.length}
          aria-valuenow={completed}
          aria-label="Setup progress"
        >
          {steps.map((step) => (
            <span
              key={step.id}
              className={cn("h-1 rounded-full transition-colors", step.done ? "bg-foreground" : "bg-muted")}
            />
          ))}
        </div>

        <ol className="divide-y rounded-xl border">
          {steps.map((step, index) => {
            const isNext = step.id === next.id
            const rowClass = "group flex items-center gap-3 px-3 py-3 sm:px-4"
            const content = (
              <>
                  {step.done ? (
                    <HugeiconsIcon icon={CheckmarkCircle02Icon} size={20} className="shrink-0 text-foreground" />
                  ) : (
                    <span
                      className={cn(
                        "grid size-5 shrink-0 place-items-center rounded-full border text-[11px] font-medium tabular-nums",
                        isNext ? "border-foreground text-foreground" : "text-muted-foreground",
                      )}
                      aria-hidden
                    >
                      {index + 1}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p
                      className={cn(
                        "text-sm font-medium",
                        step.done && "text-muted-foreground line-through decoration-muted-foreground/50",
                      )}
                    >
                      {step.title}
                      {step.done && <span className="sr-only"> (done)</span>}
                    </p>
                    {!step.done && (
                      <p className={cn("text-xs text-pretty text-muted-foreground", !isNext && "hidden sm:block")}>
                        {step.description}
                      </p>
                    )}
                  </div>
                  {isNext && (
                    <HugeiconsIcon icon={ArrowRight01Icon} size={16} className="shrink-0 text-foreground sm:hidden" />
                  )}
                  {isNext ? (
                    <Button size="sm" asChild className="max-sm:hidden">
                      <span>
                        {step.cta}
                        <HugeiconsIcon icon={ArrowRight01Icon} size={14} data-icon="inline-end" />
                      </span>
                    </Button>
                  ) : (
                    !step.done && (
                      <HugeiconsIcon
                        icon={ArrowRight01Icon}
                        size={16}
                        className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                      />
                    )
                  )}
              </>
            )
            return (
              <li key={step.id} className="first:rounded-t-xl last:rounded-b-xl overflow-hidden">
                {step.done ? (
                  <div className={rowClass}>{content}</div>
                ) : (
                  <Link
                    href={step.href}
                    className={cn(
                      rowClass,
                      "outline-none transition-colors hover:bg-muted/40 focus-visible:bg-muted/60",
                      isNext && "bg-muted/40",
                    )}
                  >
                    {content}
                  </Link>
                )}
              </li>
            )
          })}
        </ol>
      </CardContent>
    </Card>
  )
}
