import { NextRequest, NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth/server"
import { isTemplateType, type TemplateType } from "@/lib/generate-document-html"
import { parseTemplateColors } from "@/lib/document-style"
import { sendDocumentEmailForUser } from "@/lib/services/send-document"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

/**
 * POST /api/send-invoice
 * Body: { documentId, recipientEmail, message?, template?, colors?: { primary?, accent? } }
 *
 * Sends a short, plain email to the client with the document attached as a PDF
 * (rendered with the chosen template). If the PDF can't be rendered the email
 * isn't sent (502) and nothing is counted against the email limit.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json().catch(() => null)
    const template: TemplateType = isTemplateType(body?.template) ? body.template : "classic"

    const result = await sendDocumentEmailForUser(user.id, {
      documentId: typeof body?.documentId === "string" ? body.documentId : "",
      recipientEmail: typeof body?.recipientEmail === "string" ? body.recipientEmail : "",
      message: typeof body?.message === "string" ? body.message : "",
      template,
      // Custom colours are a paid feature; sending already requires a paid plan.
      colors: parseTemplateColors(body?.colors),
    })

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, ...(result.requiresUpgrade ? { requiresUpgrade: true } : {}) },
        { status: result.status }
      )
    }

    return NextResponse.json({
      success: true,
      messageId: result.messageId,
      attached: true,
    })
  } catch (error) {
    console.error("Send invoice error:", error)
    return NextResponse.json({ error: "Failed to send email" }, { status: 500 })
  }
}
