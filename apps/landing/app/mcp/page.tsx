import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight, Check, ChevronRight, X } from "lucide-react"
import { cn } from "@infinity/ui/lib/utils"
import { CopyField } from "@/components/landing/copy-field"
import { Faq } from "@/components/landing/faq"
import { FinalCta } from "@/components/landing/final-cta"
import { Eyebrow, Section, SectionHeading } from "@/components/landing/section"
import { SiteFooter } from "@/components/landing/site-footer"
import { SiteHeader } from "@/components/landing/site-header"
import { Pill, button, buttonSize, cardInset } from "@/components/landing/ui"
import { JsonLd } from "@/components/seo/json-ld"
import { APP_URL, SITE_URL } from "@/lib/config"
import { MCP_CAN, MCP_CANNOT, MCP_CLIENTS, MCP_GUIDE_FAQS, MCP_GUIDE_PATH, MCP_LIVE, MCP_URL, type McpClient } from "@/lib/mcp"
import { SOFTWARE_ID, breadcrumbLd, faqLd, graph, pageMetadata, shareImage } from "@/lib/seo"

// The setup guide for connecting an AI assistant to the MCP server in apps/web.
// Its steps live in lib/mcp.ts, shared with the short version on the home page.

const TITLE = "Invoice from Claude or ChatGPT with MCP | Infinity Invoices"
const H1 = "Connect Claude or ChatGPT to your invoices"
const DESCRIPTION =
  "Step-by-step setup for the Infinity Invoices MCP server in Claude, ChatGPT and other AI apps. Sign in, approve access, then create invoices by asking."

export const metadata: Metadata = {
  ...pageMetadata({
    title: TITLE,
    description: DESCRIPTION,
    path: MCP_GUIDE_PATH,
    keywords: [
      "invoice MCP server",
      "create invoices with Claude",
      "create invoices with ChatGPT",
      "AI invoice generator",
      "MCP invoicing",
      "Claude connector invoicing",
    ],
    image: shareImage(H1, MCP_GUIDE_PATH),
  }),
  // Until the server is live the address below doesn't answer, so keep the guide out of search
  ...(MCP_LIVE ? {} : { robots: { index: false, follow: true } }),
}

const FACTS = ["No API keys", "Every plan, including Free", "Can't delete anything"]

const STRUCTURED_DATA = graph(
  {
    "@type": "WebPage",
    "@id": `${SITE_URL}${MCP_GUIDE_PATH}`,
    url: `${SITE_URL}${MCP_GUIDE_PATH}`,
    name: TITLE,
    description: DESCRIPTION,
    inLanguage: "en",
    isPartOf: { "@id": `${SITE_URL}/#website` },
    about: { "@id": SOFTWARE_ID },
  },
  breadcrumbLd([
    { name: "Home", path: "/" },
    { name: "AI & MCP", path: MCP_GUIDE_PATH },
  ]),
  faqLd(MCP_GUIDE_FAQS),
)

const mono = "font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace]"

/** One AI app: who can use it on the left, numbered steps on the right. */
function ClientGuide({ client }: { client: McpClient }) {
  return (
    <Section id={client.id}>
      <div className="grid gap-8 lg:grid-cols-[1fr_1.6fr] lg:gap-16">
        <div>
          <Eyebrow>{client.steps.length} steps</Eyebrow>
          <h2 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            {client.id === "other" ? "Set it up in another app" : `Set it up in ${client.name}`}
          </h2>
          <p className="mt-4 text-sm text-pretty text-muted-foreground">
            <span className="font-medium text-foreground">Who can add it: </span>
            {client.availability}
          </p>
          {MCP_LIVE && <CopyField label="MCP server address" value={MCP_URL} className="mt-6 max-w-md" />}
        </div>

        <div>
          <ol className="space-y-3">
            {client.steps.map((step, i) => (
              <li key={step.title} className={cn(cardInset, "flex gap-4 p-5")}>
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-card text-xs font-medium text-muted-foreground tabular-nums ring-1 ring-border/60">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="font-medium text-pretty">{step.title}</h3>
                  {step.detail && <p className="mt-1.5 text-sm text-pretty text-muted-foreground">{step.detail}</p>}
                </div>
              </li>
            ))}
          </ol>

          {client.command && (
            <div className={cn(cardInset, "mt-3 p-5")}>
              <h3 className="font-medium">{client.command.label}</h3>
              {MCP_LIVE ? (
                <CopyField label="Run this in your terminal" value={client.command.value} className="mt-3" />
              ) : (
                <p className="mt-1.5 text-sm text-muted-foreground">The command to run appears here at launch.</p>
              )}
              <p className="mt-3 text-sm text-pretty text-muted-foreground">
                {client.command.after.split("/mcp").map((part, i, parts) => (
                  <span key={i}>
                    {part}
                    {i < parts.length - 1 && <code className={cn(mono, "rounded bg-muted px-1.5 py-0.5 text-[13px] text-foreground")}>/mcp</code>}
                  </span>
                ))}
              </p>
            </div>
          )}
        </div>
      </div>
    </Section>
  )
}

export default function McpGuidePage() {
  return (
    <div className="min-h-screen overflow-x-clip bg-background text-foreground">
      <SiteHeader />
      <main className="space-y-4 pt-4">
        <Section>
          <nav aria-label="Breadcrumb">
            <ol className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
              <li>
                <Link href="/" className="transition-colors hover:text-foreground">
                  Home
                </Link>
              </li>
              <li aria-hidden>
                <ChevronRight className="size-3.5" />
              </li>
              <li aria-current="page" className="text-foreground">
                AI &amp; MCP
              </li>
            </ol>
          </nav>

          <div className="mt-8 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <Eyebrow>Works with AI</Eyebrow>
              <Pill tone="brand">{MCP_LIVE ? "New" : "Coming soon"}</Pill>
            </div>
            <h1 className="mt-4 font-heading text-4xl font-semibold tracking-tight text-balance sm:text-5xl">{H1}</h1>
            <p className="mt-5 max-w-2xl text-pretty text-muted-foreground sm:text-lg">
              Infinity Invoices has an MCP server. Add its address to your AI app, sign in with your Infinity Invoices account
              and approve access. After that, creating an invoice is a sentence.
            </p>

            {MCP_LIVE ? (
              <CopyField label="MCP server address" value={MCP_URL} className="mt-8 max-w-md" />
            ) : (
              <p className={cn(cardInset, "mt-8 max-w-xl p-4 text-sm text-pretty text-muted-foreground")}>
                <span className="font-medium text-foreground">Not switched on yet.</span> The server address will appear here at
                launch. The steps below show what connecting will involve.
              </p>
            )}

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <a href="#claude" className={cn(button.brand, buttonSize.lg)}>
                Set up in Claude
              </a>
              <a href="#chatgpt" className={cn(button.outline, buttonSize.lg)}>
                Set up in ChatGPT
              </a>
              <a href="#other" className={cn(button.ghost, buttonSize.lg)}>
                Another app
              </a>
            </div>

            <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
              {FACTS.map((fact) => (
                <li key={fact} className="flex items-center gap-1.5">
                  <Check className="size-4 text-success" aria-hidden />
                  {fact}
                </li>
              ))}
            </ul>
          </div>
        </Section>

        <Section id="before-you-start">
          <SectionHeading
            eyebrow="Before you start"
            title="You need an account. That's all."
            description="There is nothing to install and no key to generate. Your AI app opens Infinity Invoices in the browser, you sign in, and you approve what it may do."
          />
          <div className="mt-10 flex justify-center">
            <a href={`${APP_URL}/auth/sign-up`} className={cn(button.outline, buttonSize.lg, "group")}>
              Create a free account
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </a>
          </div>
        </Section>

        {MCP_CLIENTS.map((client) => (
          <ClientGuide key={client.id} client={client} />
        ))}

        <Section id="access">
          <SectionHeading
            eyebrow="What you're approving"
            title="It acts as you, inside limits."
            description="The approval screen shows this list before anything is connected. Every assistant gets the same access, and only to your own account."
          />
          <div className="mt-12 grid gap-3 sm:gap-4 md:grid-cols-2">
            <div className={cn(cardInset, "p-5 sm:p-6")}>
              <h3 className="font-medium">A connected assistant can</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">
                {MCP_CAN.map((item) => (
                  <li key={item} className="flex gap-2.5">
                    <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                    <span className="text-pretty">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className={cn(cardInset, "p-5 sm:p-6")}>
              <h3 className="font-medium">It can&rsquo;t</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">
                {MCP_CANNOT.map((item) => (
                  <li key={item} className="flex gap-2.5">
                    <X className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span className="text-pretty">{item}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-sm text-pretty text-muted-foreground">
                New documents are saved as drafts. Nothing reaches a client until you ask the assistant to send it.
              </p>
            </div>
          </div>
        </Section>

        <Faq faqs={MCP_GUIDE_FAQS} title="Connecting an AI app: questions, answered" />

        <FinalCta />
      </main>
      <SiteFooter />
      <JsonLd data={STRUCTURED_DATA} />
    </div>
  )
}
