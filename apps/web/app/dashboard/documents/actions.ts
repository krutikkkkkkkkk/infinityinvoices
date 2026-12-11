"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { and, asc, db, documents, eq, products, sql } from "@infinity/db"
import { requireUser } from "@/lib/auth/server"
import {
  convertQuotationToInvoiceForUser,
  createDocumentForUser,
  duplicateDocumentForUser,
  enableShareLinkForUser,
  setDocumentStatusForUser,
  updateDocumentForUser,
} from "@/lib/services/documents"
import type { DocumentFormData, Product } from "@/lib/types"

// The rules for each operation live in lib/services/documents.ts (shared with the MCP server);
// these actions add the session check, cache revalidation and navigation.

/** The user's active catalogue items, for adding line items in the document form. */
export async function listActiveProducts(): Promise<Product[]> {
  const user = await requireUser()
  return db
    .select()
    .from(products)
    .where(and(eq(products.user_id, user.id), eq(products.is_active, true)))
    .orderBy(asc(products.name))
}

export async function createDocument(formData: DocumentFormData) {
  const user = await requireUser()
  const id = await createDocumentForUser(user.id, formData)

  revalidatePath("/dashboard")
  redirect(`/dashboard/documents/${id}`)
}

export async function updateDocument(id: string, formData: DocumentFormData) {
  const user = await requireUser()
  await updateDocumentForUser(user.id, id, formData)

  revalidatePath("/dashboard")
  revalidatePath(`/dashboard/documents/${id}`)
  redirect(`/dashboard/documents/${id}`)
}

export async function deleteDocument(id: string) {
  const user = await requireUser()

  await db.delete(documents).where(and(eq(documents.id, id), eq(documents.user_id, user.id)))

  revalidatePath("/dashboard")
  redirect("/dashboard")
}

export async function duplicateDocument(id: string) {
  const user = await requireUser()
  const newId = await duplicateDocumentForUser(user.id, id)

  revalidatePath("/dashboard")
  redirect(`/dashboard/documents/${newId}/edit`)
}

export async function updateDocumentStatus(id: string, status: string) {
  const user = await requireUser()
  await setDocumentStatusForUser(user.id, id, status)

  revalidatePath("/dashboard")
  revalidatePath(`/dashboard/documents/${id}`)
  revalidatePath("/dashboard/invoices")
  revalidatePath("/dashboard/quotations")
}

export async function convertToInvoice(id: string) {
  const user = await requireUser()
  const invoiceId = await convertQuotationToInvoiceForUser(user.id, id)

  revalidatePath("/dashboard")
  redirect(`/dashboard/documents/${invoiceId}`)
}

/**
 * Turns on the public link for a document (Pro only), or updates the template and colours it
 * renders with. Returns the token for /invoice/[token], or an error (returned rather than thrown so
 * production builds don't mask the message).
 */
export async function enableShareLink(
  id: string,
  style: { template?: unknown; colors?: unknown }
): Promise<{ token: string; error?: never } | { token?: never; error: string }> {
  const user = await requireUser()
  const result = await enableShareLinkForUser(user.id, id, style)
  if (result.token) revalidatePath(`/dashboard/documents/${id}`)
  return result
}

/** Turns the public link off and replaces its token, so the old URL never works again. */
export async function disableShareLink(id: string) {
  const user = await requireUser()

  await db
    .update(documents)
    .set({ share_enabled: false, share_token: sql`gen_random_uuid()` })
    .where(and(eq(documents.id, id), eq(documents.user_id, user.id)))

  revalidatePath(`/dashboard/documents/${id}`)
}
