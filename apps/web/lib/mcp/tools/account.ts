import "server-only"

import { z } from "zod"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { getOverviewData, getProfile } from "@/lib/dashboard/overview"
import { getPlanOverview } from "@/lib/dashboard/plan"
import { DATE_PRESETS, resolveDashboardPeriod } from "@/lib/date-range"
import type { McpUser } from "@/lib/mcp/auth"
import { guarded, isoDate, ok, READ } from "@/lib/mcp/helpers"

const round = (value: number) => Math.round(value * 100) / 100

export function registerAccountTools(server: McpServer, user: McpUser) {
  server.registerTool(
    "get_account",
    {
      title: "Get account",
      description:
        "The signed-in user's business profile (company details, default currency, invoice numbering, payment details printed on documents), their plan with its limits and features, and this month's usage. Call this first to learn the default currency and what the plan allows.",
      inputSchema: {},
      annotations: READ,
    },
    guarded("get_account", async () => {
      const [profile, plan] = await Promise.all([getProfile(user.id), getPlanOverview(user.id)])
      return ok({
        user: { email: user.email, name: user.name },
        business: {
          company_name: profile?.company_name ?? null,
          company_address: profile?.company_address ?? null,
          gst_id: profile?.gst_id ?? null,
          email: profile?.email ?? null,
          phone: profile?.phone ?? null,
          default_currency: profile?.default_currency ?? "INR",
          financial_year_start_month: profile?.financial_year_start ?? 4,
          invoice_prefix: profile?.invoice_prefix ?? "INV",
          invoice_start_number: profile?.invoice_start_number ?? 1,
        },
        payment_details: {
          upi_id: profile?.upi_id ?? null,
          paypal_email: profile?.paypal_email ?? null,
          bank_name: profile?.bank_name ?? null,
          bank_account_name: profile?.bank_account_name ?? null,
          bank_account_number: profile?.bank_account_number ?? null,
          bank_routing_number: profile?.bank_routing_number ?? null,
          bank_swift_code: profile?.bank_swift_code ?? null,
        },
        plan: {
          id: plan.planId,
          name: plan.planId === "lifetime" ? "Lifetime" : plan.plan.name,
          email_sending: plan.isPaid,
          share_links: plan.plan.shareLinks,
          recurring_invoices: plan.plan.recurringInvoices,
          custom_branding: plan.plan.customBranding,
        },
        // A limit of -1 means unlimited
        usage_this_month: {
          invoices: plan.usage.invoices,
          quotations: plan.usage.quotations,
          emails: plan.usage.emails,
          resets_on: plan.resetsAt,
        },
        clients: plan.usage.clients,
      })
    })
  )

  server.registerTool(
    "get_overview",
    {
      title: "Get revenue overview",
      description:
        "Money owed and money collected, per currency: outstanding and overdue balances with an ageing breakdown (as of today), plus what was invoiced and collected in a period. The period defaults to the current financial year. Totals are never converted between currencies.",
      inputSchema: {
        period: z
          .enum([...DATE_PRESETS, "all"])
          .optional()
          .describe("A preset period. Ignored when from or to is given. Default: this-fy (current financial year)."),
        from: isoDate.optional().describe("Start of a custom period (invoice issue date), YYYY-MM-DD."),
        to: isoDate.optional().describe("End of a custom period (invoice issue date), YYYY-MM-DD."),
      },
      annotations: READ,
    },
    guarded("get_overview", async ({ period, from, to }: { period?: string; from?: string; to?: string }) => {
      const profile = await getProfile(user.id)
      const resolved = resolveDashboardPeriod(
        from || to ? { from, to } : { range: period },
        profile?.financial_year_start || 4
      )
      const overview = await getOverviewData(user.id, profile, resolved)

      return ok({
        period: { label: resolved.label, from: resolved.from || null, to: resolved.to || null },
        primary_currency: overview.primaryCurrency,
        by_currency: overview.currencies.map((code) => {
          const data = overview.byCurrency[code]
          const aging = data.aging.all
          return {
            currency: code,
            // Open balances today, whatever the period
            outstanding: { amount: round(data.outstanding), invoices: data.outstandingCount },
            overdue: { amount: round(data.overdue), invoices: data.overdueCount },
            ageing_by_days_past_due: {
              not_yet_due: round(aging.current),
              "1_to_15": round(aging.d1to15),
              "16_to_30": round(aging.d16to30),
              "31_to_45": round(aging.d31to45),
              over_45: round(aging.d45plus),
            },
            // Sent, paid and overdue invoices issued within the period
            in_period: {
              invoiced: round(data.totals.invoiced),
              invoices: data.totals.invoicedCount,
              collected: round(data.totals.paid),
              paid_invoices: data.totals.paidCount,
              collected_previous_period: data.previousPaid === null ? null : round(data.previousPaid),
            },
          }
        }),
      })
    })
  )
}
