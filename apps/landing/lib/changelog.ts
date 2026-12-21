// What changed in Infinity Invoices, newest first. Read by /changelog and the sitemap.
//
// To publish an update: add a release at the top of RELEASES. Write for the people using the app:
// say what they can now do, not what the code does ("Import unpaid invoices from a CSV file", not
// "add CSV import action"). Keep text plain (no markup) so it also works in search results.

export type ChangeType = "new" | "improved" | "fixed"

export type Change = {
  type: ChangeType
  text: string
  /** Optional link for more detail, e.g. a guide or the setting in the app. */
  link?: { href: string; label: string }
}

export type Release = {
  /** Anchor on the page: /changelog#<id>. Don't change it once published, people link to it. */
  id: string
  /** ISO date (YYYY-MM-DD) the release went live. */
  date: string
  title: string
  /** One or two sentences on what this release is about. */
  summary?: string
  changes: Change[]
}

export const CHANGE_LABELS: Record<ChangeType, string> = {
  new: "New",
  improved: "Improved",
  fixed: "Fixed",
}

export const RELEASES: Release[] = [
  {
    id: "email-copies-and-reminders",
    date: "2026-12-21",
    title: "A copy of every email you send",
    changes: [
      {
        type: "new",
        text: "You get a copy (Cc) of every email sent to a client: invoices, quotations, payment reminders, automatic reminders and refund notes. It goes to the business email in your Settings, or your login email if that's empty.",
      },
      {
        type: "fixed",
        text: "Send Reminder on an invoice works even when that client's automatic reminders are off. The switch now only controls the automatic ones.",
      },
      {
        type: "new",
        text: "Preview an invoice or quotation email before you send it: see the subject, who it goes to and copies, and the message exactly as your client will get it.",
      },
      {
        type: "fixed",
        text: "Deleting a client, editing one or switching their automatic reminders on or off works again, instead of showing \"Something went wrong\". Saving products is fixed too.",
      },
    ],
  },
  {
    id: "late-fee-and-balance-fixes",
    date: "2026-12-19",
    title: "Late fee and balance fixes",
    changes: [
      { type: "fixed", text: "Late fees are only added to invoices you have sent. Drafts past their due date are left alone." },
      { type: "fixed", text: "Editing an invoice keeps a late fee that was already added to it." },
      { type: "fixed", text: "Duplicated invoices and new recurring drafts no longer copy the original invoice's late fee." },
      { type: "fixed", text: "A paid invoice whose total you raise goes back to open, showing what is still owed." },
      { type: "improved", text: "A client with a partly paid invoice can't be deleted, the same as a client with a paid one." },
    ],
  },
  {
    id: "ai-assistants-and-payments",
    date: "2026-12-11",
    title: "Use Infinity Invoices from your AI assistant",
    summary:
      "Connect Claude, ChatGPT or another assistant that supports MCP, and create invoices, record payments and chase overdue invoices in plain language.",
    changes: [
      {
        type: "new",
        text: "An MCP server for AI assistants, on every plan including Free. It has the same limits as the dashboard and can't delete anything.",
        link: { href: "/mcp", label: "Setup guide" },
      },
      { type: "new", text: "Issue credit notes against an invoice to reduce what the client owes." },
      { type: "improved", text: "Clients with paid invoices can no longer be deleted, so money you received stays tied to who paid it." },
      { type: "improved", text: "Invoice, quotation, product and client lists are paginated and easier to use on a phone." },
    ],
  },
  {
    id: "csv-import-and-numbering",
    date: "2026-12-03",
    title: "Import invoices and choose your own numbering",
    changes: [
      {
        type: "new",
        text: "Bring your unpaid invoices over from another invoicing app with a CSV export. Amounts already paid carry over, so the balance due is right from day one. Pro and Lifetime.",
      },
      { type: "new", text: "Set your own invoice prefix and starting number in Settings, for example INV/2026-27/0101." },
      { type: "improved", text: "Partly paid invoices show the balance still due everywhere, including the dashboard and client pages." },
    ],
  },
  {
    id: "refund-notes-and-gst",
    date: "2026-11-17",
    title: "Refund notes and GST layouts",
    changes: [
      { type: "new", text: "Record money you return to a client with a refund note, on every plan. Emailing refund notes is part of Pro." },
      { type: "new", text: "GST layouts for the invoice templates, with the fields a tax invoice in India needs." },
      { type: "improved", text: "An invoice's page shows the client it's linked to, with a link to their details." },
      { type: "new", text: "Free invoicing guides on the blog, from payment terms to billing international clients.", link: { href: "/blog", label: "Read the blog" } },
    ],
  },
  {
    id: "logo-backgrounds",
    date: "2026-11-05",
    title: "More control over your logo",
    changes: [{ type: "improved", text: "Choose a background for your logo on invoices, so it reads well on every template." }],
  },
  {
    id: "pdf-share-links-lifetime",
    date: "2026-11-01",
    title: "PDF downloads, share links and a Lifetime plan",
    changes: [
      { type: "new", text: "Download any invoice or quotation as a PDF." },
      { type: "new", text: "Share an invoice with a private link your client can open in a browser. Pro and Lifetime." },
      { type: "new", text: "A Lifetime plan: pay $29 once and keep Pro for good. It replaces the yearly Pro plan." },
      { type: "improved", text: "Show or hide your password while you type it." },
    ],
  },
]

/** Date of the newest release, for the sitemap. */
export const LATEST_RELEASE_DATE = RELEASES[0]?.date

/** "19 December 2026" */
export function formatReleaseDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })
}
