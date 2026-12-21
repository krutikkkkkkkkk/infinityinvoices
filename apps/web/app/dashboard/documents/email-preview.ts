"use server"

import { requireUser } from "@/lib/auth/server"
import { previewDocumentEmailForUser, type DocumentEmailPreview } from "@/lib/services/send-document"

/** The email the send dialog would send for one of the user's documents, without sending it. */
export async function previewDocumentEmail(input: {
  documentId: string
  recipientEmail: string
  message?: string
}): Promise<DocumentEmailPreview> {
  const user = await requireUser()
  return previewDocumentEmailForUser(user.id, {
    documentId: typeof input?.documentId === "string" ? input.documentId : "",
    recipientEmail: typeof input?.recipientEmail === "string" ? input.recipientEmail : "",
    message: typeof input?.message === "string" ? input.message : "",
  })
}
