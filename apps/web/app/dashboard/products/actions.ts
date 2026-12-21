"use server"

import { and, asc, db, eq, products } from "@infinity/db"
import { requireUser } from "@/lib/auth/server"
import { saveProductForUser, type ProductInput } from "@/lib/services/products"
import type { Product } from "@/lib/types"

// No type re-exports here: see the note in app/dashboard/clients/actions.ts.

export async function listProducts(): Promise<Product[]> {
  const user = await requireUser()
  return db.select().from(products).where(eq(products.user_id, user.id)).orderBy(asc(products.name))
}

/** Creates a product, or updates it when `productId` is given (only the user's own). */
export async function saveProduct(input: ProductInput, productId?: string) {
  const user = await requireUser()
  await saveProductForUser(user.id, input, productId)
}

export async function deleteProduct(productId: string) {
  const user = await requireUser()
  await db.delete(products).where(and(eq(products.id, productId), eq(products.user_id, user.id)))
}
