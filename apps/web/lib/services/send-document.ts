import "server-only"

import { Resend } from "resend"
import { and, asc, db, documents, eq, lineItems, profiles, subscriptions } from "@infinity/db"
import { consumeUsage } from "@/lib/usage"
import { hasPaidPlan } from "@/lib/plans"
import { documentFileName, formatDate, formatMoney, type DocumentWithItems, type TemplateColors, type TemplateType } from "@/lib/generate-document-html"
import { renderDocumentPdf } from "@/lib/pdf/render"
import { getInvoiceBalance } from "@/lib/invoice-balance"
import { buildDocumentEmail, senderFrom } from "@/lib/email/templates"
import { ownerCopyAddress } from "@/lib/email/owner-copy"

const EMAIL_REGEX = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_MESSAGE_LENGTH = 2000

export interface SendDocumentInput {
  documentId: string
  recipientEmail: string
  message?: string
  template?: TemplateType
  /** Custom colours are a paid feature; sending already requires a paid plan. */
  colors?: Partial<TemplateColors>
}

export type SendDocumentResult =
  | { ok: true; messageId?: string; recipient: string; number: string }
  | { ok: false; status: number; error: string; requiresUpgrade?: boolean }

/**
 * Emails one of the user's documents to a recipient with the PDF attached (rendered with the chosen
 * template). Shared by /api/send-invoice and the MCP server; callers have already authenticated
 * `userId`, and every query is scoped to it.
 *
 * If the PDF can't be rendered the email isn't sent (502) and nothing is counted against the email
 * limit. `status` is the HTTP status the dashboard route answers with.
 */
export async function sendDocumentEmailForUser(userId: string, input: SendDocumentInput): Promise<SendDocumentResult> {
  // Email sending is only available on paid plans (Pro / Lifetime)
  const [subscription] = await db
    .select({ plan: subscriptions.plan, status: subscriptions.status })
    .from(subscriptions)
    .where(eq(subscriptions.user_id, userId))
    .limit(1)

  if (!hasPaidPlan(subscription)) {
    return {
      ok: false,
      status: 403,
      error: "PRO_REQUIRED:Email sending is a Pro feature. Upgrade to Pro for unlimited email sending and advanced features.",
      requiresUpgrade: true,
    }
  }

  const documentId = input.documentId
  const recipientEmail = input.recipientEmail.trim()
  const message = (input.message ?? "").trim().slice(0, MAX_MESSAGE_LENGTH)
  const template: TemplateType = input.template ?? "classic"

  if (!documentId || !recipientEmail) {
    return { ok: false, status: 400, error: "Missing required fields" }
  }
  if (!EMAIL_REGEX.test(recipientEmail)) {
    return { ok: false, status: 400, error: "Invalid recipient email" }
  }

  const document = UUID_REGEX.test(documentId)
    ? await db.query.documents.findFirst({
        where: and(eq(documents.id, documentId), eq(documents.user_id, userId)),
        with: { line_items: { orderBy: [asc(lineItems.sort_order)] } },
      })
    : undefined

  if (!document) {
    return { ok: false, status: 404, error: "Document not found" }
  }

  const [profile] = await db.select().from(profiles).where(eq(profiles.id, userId)).limit(1)

  const rendered = await renderDocumentPdf(document as DocumentWithItems, profile, template, input.colors)

  // Never send without the PDF: the email body points the client to the attachment. Nothing is
  // counted against the email limit, so the user can simply retry.
  if (!rendered.pdf) {
    return {
      ok: false,
      status: 502,
      error: "Couldn't generate the PDF, so the email wasn't sent. Please try again in a moment.",
    }
  }

  // Count the email against the monthly limit only once there's a PDF to send
  const usage = await consumeUsage(userId, "email")
  if (!usage.allowed) {
    return {
      ok: false,
      status: 403,
      error: `PRO_REQUIRED:You've reached your monthly limit of ${usage.limit} emails.`,
      requiresUpgrade: true,
    }
  }

  const email = composeDocumentEmail(document, profile, message)

  const resend = new Resend(process.env.RESEND_API_KEY)
  const { data, error } = await resend.emails.send({
    from: senderFrom(profile?.company_name),
    to: recipientEmail,
    // The sender keeps a copy of everything that goes to their client
    cc: await ownerCopyAddress(userId, profile?.email, recipientEmail),
    replyTo: profile?.email || undefined,
    subject: email.subject,
    html: email.html,
    text: email.text,
    attachments: [{ filename: rendered.fileName, content: rendered.pdf, contentType: "application/pdf" }],
    headers: { "X-Mailer": "Infinity Invoices" },
  })

  if (error) {
    console.error("Resend error:", error)
    return { ok: false, status: 500, error: error.message }
  }

  if (document.status === "draft") {
    await db.update(documents).set({ status: "sent" }).where(and(eq(documents.id, documentId), eq(documents.user_id, userId)))
  }

  return { ok: true, messageId: data?.id, recipient: recipientEmail, number: document.number }
}

type ComposableDocument = Parameters<typeof getInvoiceBalance>[0] & {
  type: "invoice" | "quotation"
  number: string | null
  currency: string
  due_date: string | null
  valid_until: string | null
  client_name: string | null
}
type ComposableProfile = { company_name?: string | null; email?: string | null; phone?: string | null } | null | undefined

/** The email a client gets for a document. Shared by sending and the preview, so they always match. */
function composeDocumentEmail(document: ComposableDocument, profile: ComposableProfile, message: string) {
  const isQuote = document.type === "quotation"
  // Invoices are billed for what is still owed after payments and credit notes
  const amount = isQuote ? Number(document.grand_total) : getInvoiceBalance(document).remaining
  const dateValue = isQuote ? document.valid_until || document.due_date : document.due_date
  const companyName = profile?.company_name?.trim() || "Your Company"

  return buildDocumentEmail({
    kind: isQuote ? "quotation" : "invoice",
    number: document.number || "DRAFT",
    amount: formatMoney(amount, document.currency),
    dateLine: dateValue ? formatDate(dateValue, "long") : null,
    message,
    clientName: document.client_name,
    hasAttachment: true,
    sender: { companyName, email: profile?.email, phone: profile?.phone },
  })
}

export type DocumentEmailPreview =
  | {
      ok: true
      from: string
      to: string
      cc: string | null
      replyTo: string | null
      subject: string
      html: string
      attachment: string
    }
  | { ok: false; error: string }

/**
 * What /api/send-invoice would send, without sending it: no plan check, no usage counted and no PDF
 * rendered. Scoped to `userId` like the send itself.
 */
export async function previewDocumentEmailForUser(
  userId: string,
  input: { documentId: string; recipientEmail: string; message?: string }
): Promise<DocumentEmailPreview> {
  if (!UUID_REGEX.test(input.documentId)) return { ok: false, error: "Document not found" }
  const recipient = (input.recipientEmail ?? "").trim()
  const message = (input.message ?? "").trim().slice(0, MAX_MESSAGE_LENGTH)

  const [[document], [profile]] = await Promise.all([
    db.select().from(documents).where(and(eq(documents.id, input.documentId), eq(documents.user_id, userId))).limit(1),
    db.select().from(profiles).where(eq(profiles.id, userId)).limit(1),
  ])
  if (!document) return { ok: false, error: "Document not found" }

  const email = composeDocumentEmail(document, profile, message)
  const validRecipient = EMAIL_REGEX.test(recipient)
  return {
    ok: true,
    from: senderFrom(profile?.company_name),
    to: recipient,
    cc: validRecipient ? ((await ownerCopyAddress(userId, profile?.email, recipient)) ?? null) : null,
    replyTo: profile?.email || null,
    subject: email.subject,
    html: email.html,
    attachment: documentFileName(document),
  }
}
