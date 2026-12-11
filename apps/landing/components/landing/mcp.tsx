import type { ReactNode } from "react"
import type { LucideIcon } from "lucide-react"
import { ArrowRight, BellRing, Check, FileText, HandCoins, ReceiptText, Sparkles, Wallet } from "lucide-react"
import { cn } from "@infinity/ui/lib/utils"
import { APP_URL } from "@/lib/config"
import { MCP_CLIENTS, MCP_GUIDE_PATH, MCP_LIVE, MCP_URL } from "@/lib/mcp"
import { CopyField } from "./copy-field"
import { StatusBadge, formatUSD } from "./invoice-bits"
import { McpSetupTabs } from "./mcp-setup-tabs"
import { InView } from "./motion"
import { Eyebrow, Section } from "./section"
import { IconChip, Pill, button, buttonSize, cardInset } from "./ui"

// Everything claimed in this section has to match what the MCP server in apps/web can do.
// It reads and writes clients, products, invoices, quotations and payments, and never deletes.
// The AI apps named here and their setup steps come from MCP_CLIENTS in lib/mcp.ts. The section is
// live by default; NEXT_PUBLIC_MCP_LIVE=false turns it back into "Coming soon".

const INVOICE_NUMBER = "2026-033"
const INVOICE_AMOUNT = 1800

const WORK: { label: string; detail: string }[] = [
  { label: "Found client", detail: "Northwind Coffee Co." },
  { label: "Created invoice", detail: INVOICE_NUMBER },
]

// Each row of the conversation arrives a beat after the one before it.
const ARRIVE = "motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 duration-500 fill-mode-both"

/** A request typed into an AI app, the work it does in the account, and its answer. */
function Conversation() {
  return (
    <div aria-hidden>
      <div className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-3 sm:px-5">
        <span className="inline-flex items-center gap-2 text-sm font-medium whitespace-nowrap">
          <Sparkles className="size-4 text-primary" />
          Your AI assistant
        </span>
        <Pill tone="good" className="whitespace-nowrap">
          <span className="size-1.5 rounded-full bg-current" />
          <span className="sm:hidden">Connected</span>
          <span className="hidden sm:inline">Infinity Invoices connected</span>
        </Pill>
      </div>

      <div className="space-y-4 p-4 text-sm sm:p-5">
        <p className={cn(ARRIVE, "ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-foreground px-3.5 py-2.5 text-pretty text-background delay-200")}>
          Invoice Northwind Coffee {formatUSD(INVOICE_AMOUNT)} for the website design. Net 14.
        </p>

        <ul className="space-y-2 text-xs text-muted-foreground">
          {WORK.map(({ label, detail }, i) => (
            <li key={label} className={cn(ARRIVE, "flex items-center gap-2")} style={{ animationDelay: `${700 + i * 350}ms` }}>
              <span className="grid size-4 shrink-0 place-items-center rounded-full bg-success/10 text-success">
                <Check className="size-2.5" />
              </span>
              {label}
              <span className="truncate font-medium text-foreground tabular-nums">{detail}</span>
            </li>
          ))}
        </ul>

        <div className={cn(ARRIVE, "rounded-2xl rounded-bl-md bg-card p-3.5 ring-1 ring-border/60 sm:max-w-[92%]")} style={{ animationDelay: "1500ms" }}>
          <p className="text-pretty">Done. Invoice {INVOICE_NUMBER} is saved as a draft, due in 14 days.</p>
          <div className="mt-3 flex items-center gap-2 rounded-lg bg-background px-2.5 py-2 text-xs ring-1 ring-border/60">
            <span className="grid size-6 shrink-0 place-items-center rounded bg-destructive/10 text-destructive">
              <FileText className="size-3.5" />
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate font-medium">Northwind Coffee Co.</span>
              <span className="block text-muted-foreground tabular-nums">{formatUSD(INVOICE_AMOUNT)} · Net 14</span>
            </span>
            <StatusBadge status="draft" />
          </div>
        </div>
      </div>
    </div>
  )
}

const ASKS: { icon: LucideIcon; ask: string; result: string; tag?: ReactNode }[] = [
  {
    icon: Wallet,
    ask: "Who still owes me money?",
    result: "Outstanding and overdue totals in each currency, and how long every unpaid invoice has been waiting.",
  },
  {
    icon: ReceiptText,
    ask: "Quote Kestrel Labs $640 for a logo refresh.",
    result: "Drafts the quotation, then converts it to an invoice when they say yes.",
  },
  {
    icon: HandCoins,
    ask: "Northwind paid $900 of invoice 2026-031.",
    result: "Records the partial payment and works out the balance that is left.",
  },
  {
    icon: BellRing,
    ask: "Chase Harbor & Pine about the overdue one.",
    result: "Emails a payment reminder with your business name on it.",
    tag: <Pill tone="brand">Pro</Pill>,
  },
]

export function Mcp() {
  return (
    <Section id="mcp">
      <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-16">
        <InView reveal>
          <div className="flex flex-wrap items-center gap-2">
            <Eyebrow>Works with AI</Eyebrow>
            <Pill tone="brand">{MCP_LIVE ? "New" : "Coming soon"}</Pill>
          </div>
          <h2 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Or skip the form and just ask.</h2>
          <p className="mt-4 text-pretty text-muted-foreground">
            Infinity Invoices has an MCP server. Connect Claude, ChatGPT or another AI assistant that supports MCP to your
            account, then create invoices and quotations, record payments and chase overdue invoices in plain language.
          </p>

          {MCP_LIVE ? (
            <>
              <CopyField label="MCP server address" value={MCP_URL} className="mt-8 max-w-md" />
              <McpSetupTabs clients={MCP_CLIENTS} className="mt-6 max-w-md" />
              <a href={MCP_GUIDE_PATH} className={cn(button.outline, buttonSize.default, "group mt-6")}>
                Full setup guide
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </a>
            </>
          ) : (
            <a href={`${APP_URL}/auth/sign-up`} className={cn(button.outline, buttonSize.lg, "mt-8")}>
              Create a free account
            </a>
          )}

          <p className="mt-6 max-w-md text-xs text-pretty text-muted-foreground">
            On every plan, including Free, with the same limits as the dashboard. No API keys: you sign in with your own
            account and approve access. It can&rsquo;t delete anything or change your billing.
          </p>
        </InView>

        <InView reveal className={cn(cardInset, "min-w-0 overflow-hidden")} style={{ transitionDelay: "100ms" }}>
          <Conversation />
        </InView>
      </div>

      <ul className="mt-12 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        {ASKS.map(({ icon, ask, result, tag }, i) => (
          <li key={ask} className="flex">
            <InView reveal className={cn(cardInset, "flex flex-1 flex-col gap-4 p-5")} style={{ transitionDelay: `${i * 100}ms` }}>
              <div className="flex items-center justify-between gap-2">
                <IconChip icon={icon} className="bg-card" />
                {tag}
              </div>
              <div>
                <h3 className="font-medium text-pretty">&ldquo;{ask}&rdquo;</h3>
                <p className="mt-1.5 text-sm text-pretty text-muted-foreground">{result}</p>
              </div>
            </InView>
          </li>
        ))}
      </ul>
    </Section>
  )
}
