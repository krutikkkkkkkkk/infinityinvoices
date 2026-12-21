import "server-only"

import { and, clients, db, documents, eq, inArray } from "@infinity/db"
import type { Profile } from "@/lib/types"

export type GettingStartedStepId = "business" | "payment" | "client" | "invoice" | "send"

export interface GettingStartedStep {
  id: GettingStartedStepId
  title: string
  description: string
  href: string
  cta: string
  done: boolean
}

export interface GettingStarted {
  steps: GettingStartedStep[]
  completed: number
  /** True once the user has created any invoice; the dashboard greets newcomers differently. */
  hasInvoices: boolean
  /**
   * True once an invoice has gone out: the checklist's goal. Existing accounts stop seeing it
   * from then on even if they skipped a step (the profile nudge still covers payment details).
   */
  finished: boolean
}

/** The first-run checklist on the dashboard home: from an empty account to a sent invoice. */
export async function getGettingStarted(userId: string, profile: Profile | null): Promise<GettingStarted> {
  const [clientCount, invoiceCount, sentCount] = await Promise.all([
    db.$count(clients, eq(clients.user_id, userId)),
    db.$count(documents, and(eq(documents.user_id, userId), eq(documents.type, "invoice"))),
    db.$count(
      documents,
      and(
        eq(documents.user_id, userId),
        eq(documents.type, "invoice"),
        inArray(documents.status, ["sent", "paid", "overdue"]),
      ),
    ),
  ])

  const hasPayment = !!(profile?.upi_id || profile?.paypal_email || profile?.bank_name)

  const steps: GettingStartedStep[] = [
    {
      id: "business",
      title: "Set up your business",
      description: "Your name, currency and contact details for the top of every invoice.",
      href: "/onboarding",
      cta: "Set up",
      done: !!profile?.company_name,
    },
    {
      id: "payment",
      title: "Add how clients pay you",
      description: "UPI, bank transfer or PayPal, printed on invoices so clients can pay straight away.",
      href: "/dashboard/settings",
      cta: "Add",
      done: hasPayment,
    },
    {
      id: "client",
      title: "Add your first client",
      description: "Save their details once and pick them on any invoice.",
      href: "/dashboard/clients",
      cta: "Add client",
      // Invoices can name a client without saving one, so a first invoice covers this step too
      done: clientCount > 0 || invoiceCount > 0,
    },
    {
      id: "invoice",
      title: "Create your first invoice",
      description: "Pick a template, add your items, and taxes and totals work themselves out.",
      href: "/dashboard/documents/new?type=invoice",
      cta: "Create",
      done: invoiceCount > 0,
    },
    {
      id: "send",
      title: "Send it to your client",
      description: "Download the PDF or email it, then mark it as sent so you can track payment.",
      href: "/dashboard/invoices",
      cta: "View invoices",
      done: sentCount > 0,
    },
  ]

  return {
    steps,
    completed: steps.filter((s) => s.done).length,
    hasInvoices: invoiceCount > 0,
    finished: sentCount > 0,
  }
}
