import "server-only"

import { and, db, eq, products } from "@infinity/db"
import { UserError } from "@/lib/services/errors"

// Catalogue operations for one user, shared by the dashboard's server actions and the MCP server.
// Callers have already authenticated `userId`; every query is scoped to it.

export interface ProductInput {
  name: string
  description: string | null
  unit: string
  rate: number
  tax_rate: number
  hsn_code: string | null
}

function toRow(input: ProductInput) {
  return {
    name: input.name.trim(),
    description: input.description || null,
    unit: input.unit || "unit",
    rate: Number(input.rate) || 0,
    tax_rate: Number(input.tax_rate) || 0,
    hsn_code: input.hsn_code || null,
  }
}

/**
 * Creates a product, or updates it when `productId` is given (only the user's own).
 * Returns the product's id, or null when `productId` isn't one of the user's products.
 */
export async function saveProductForUser(userId: string, input: ProductInput, productId?: string): Promise<string | null> {
  if (!input.name?.trim()) throw new UserError("Product name is required")

  if (productId) {
    const [updated] = await db
      .update(products)
      .set(toRow(input))
      .where(and(eq(products.id, productId), eq(products.user_id, userId)))
      .returning({ id: products.id })
    return updated?.id ?? null
  }

  const [created] = await db
    .insert(products)
    .values({ ...toRow(input), user_id: userId })
    .returning({ id: products.id })
  return created.id
}
