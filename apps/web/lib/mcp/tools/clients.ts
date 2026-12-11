import "server-only"

import { z } from "zod"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { and, asc, clients, count, db, desc, documents, eq, ilike, or, products } from "@infinity/db"
import type { McpUser } from "@/lib/mcp/auth"
import { CREATE, documentSummary, fail, guarded, likePattern, ok, READ, text, UPDATE, uuid } from "@/lib/mcp/helpers"
import { addClientForUser, updateClientForUser } from "@/lib/services/clients"
import { saveProductForUser } from "@/lib/services/products"

type ClientRow = typeof clients.$inferSelect
type ProductRow = typeof products.$inferSelect

function clientOut(row: ClientRow) {
  return {
    id: row.id,
    name: row.name,
    company_name: row.company_name,
    contact_person: row.contact_person,
    email: row.email,
    phone: row.phone,
    address: row.address,
    gst_id: row.gst_id,
    pan_number: row.pan_number,
    auto_reminder: row.auto_reminder,
    created_at: row.created_at,
  }
}

function productOut(row: ProductRow) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    unit: row.unit,
    rate: row.rate,
    tax_rate: row.tax_rate,
    hsn_code: row.hsn_code,
    is_active: row.is_active,
  }
}

const clientFields = {
  company_name: text(200).optional().describe("Registered company name, if different from the display name."),
  contact_person: text(200).optional(),
  email: z.string().trim().email().max(320).optional().describe("Where invoices and reminders are sent."),
  phone: text(50).optional(),
  address: text(1000).optional().describe("Billing address, printed on documents."),
  gst_id: text(50).optional().describe("GSTIN or other tax ID."),
  pan_number: text(50).optional(),
}

const productFields = {
  description: text(1000).optional(),
  unit: text(30).optional().describe('Unit the rate applies to, e.g. "hour", "day", "piece". Default "unit".'),
  tax_rate: z.number().min(0).max(100).optional().describe("Tax percentage applied to this item, e.g. 18."),
  hsn_code: text(30).optional().describe("HSN / SAC code for GST invoices."),
}

const rate = z.number().finite().min(0).max(999_999_999)

async function findClient(userId: string, clientId: string) {
  const [client] = await db
    .select()
    .from(clients)
    .where(and(eq(clients.id, clientId), eq(clients.user_id, userId)))
    .limit(1)
  return client
}

export function registerClientTools(server: McpServer, user: McpUser) {
  server.registerTool(
    "list_clients",
    {
      title: "List clients",
      description: "The user's clients, alphabetically. Search matches the name, company name and email. Use this to find a client_id before creating a document.",
      inputSchema: {
        search: text(100).optional(),
        limit: z.number().int().min(1).max(100).optional().describe("Default 50."),
        offset: z.number().int().min(0).optional(),
      },
      annotations: READ,
    },
    guarded("list_clients", async ({ search, limit = 50, offset = 0 }: { search?: string; limit?: number; offset?: number }) => {
      const pattern = search ? likePattern(search) : null
      const where = and(
        eq(clients.user_id, user.id),
        pattern ? or(ilike(clients.name, pattern), ilike(clients.company_name, pattern), ilike(clients.email, pattern)) : undefined
      )
      const [rows, [{ total }]] = await Promise.all([
        db.select().from(clients).where(where).orderBy(asc(clients.name), asc(clients.id)).limit(limit).offset(offset),
        db.select({ total: count() }).from(clients).where(where),
      ])
      return ok({ total, offset, clients: rows.map(clientOut) })
    })
  )

  server.registerTool(
    "get_client",
    {
      title: "Get client",
      description: "One client with their 10 most recent invoices and quotations.",
      inputSchema: { client_id: uuid("The client's id, from list_clients.") },
      annotations: READ,
    },
    guarded("get_client", async ({ client_id }: { client_id: string }) => {
      const client = await findClient(user.id, client_id)
      if (!client) return fail("Client not found")

      const recent = await db
        .select()
        .from(documents)
        .where(and(eq(documents.user_id, user.id), eq(documents.client_id, client.id)))
        .orderBy(desc(documents.created_at))
        .limit(10)
      return ok({ ...clientOut(client), recent_documents: recent.map(documentSummary) })
    })
  )

  server.registerTool(
    "create_client",
    {
      title: "Create client",
      description: "Adds a client. The Free plan allows up to 10 clients. Check list_clients first so the same client isn't added twice.",
      inputSchema: { name: text(200).min(1).describe("Display name of the person or business."), ...clientFields },
      annotations: CREATE,
    },
    guarded("create_client", async (input: { name: string } & Partial<Record<keyof typeof clientFields, string>>) => {
      const { id, error } = await addClientForUser(user.id, {
        name: input.name,
        company_name: input.company_name ?? "",
        contact_person: input.contact_person ?? "",
        email: input.email ?? "",
        phone: input.phone ?? "",
        address: input.address ?? "",
        gst_id: input.gst_id ?? "",
        pan_number: input.pan_number ?? "",
        auto_reminder: false,
      })
      if (error || !id) return fail(error ?? "Client could not be created")
      const client = await findClient(user.id, id)
      return ok(client ? clientOut(client) : { id })
    })
  )

  server.registerTool(
    "update_client",
    {
      title: "Update client",
      description:
        "Changes a client's details. Only the fields you pass are changed; pass an empty string to clear one. Documents already issued keep the client details printed on them.",
      inputSchema: {
        client_id: uuid("The client's id, from list_clients."),
        name: text(200).min(1).optional(),
        ...clientFields,
        // An empty string clears the email
        email: z.union([z.string().trim().email().max(320), z.literal("")]).optional(),
      },
      annotations: UPDATE,
    },
    guarded(
      "update_client",
      async ({ client_id, ...patch }: { client_id: string; name?: string } & Partial<Record<keyof typeof clientFields, string>>) => {
        const existing = await findClient(user.id, client_id)
        if (!existing) return fail("Client not found")

        const { error } = await updateClientForUser(user.id, client_id, {
          name: patch.name ?? existing.name,
          company_name: patch.company_name ?? existing.company_name ?? "",
          contact_person: patch.contact_person ?? existing.contact_person ?? "",
          email: patch.email ?? existing.email ?? "",
          phone: patch.phone ?? existing.phone ?? "",
          address: patch.address ?? existing.address ?? "",
          gst_id: patch.gst_id ?? existing.gst_id ?? "",
          pan_number: patch.pan_number ?? existing.pan_number ?? "",
          auto_reminder: existing.auto_reminder,
        })
        if (error) return fail(error)
        const client = await findClient(user.id, client_id)
        return ok(client ? clientOut(client) : { id: client_id })
      }
    )
  )

  server.registerTool(
    "list_products",
    {
      title: "List products and services",
      description:
        "The user's catalogue of products and services with their usual rate and tax. Use it to price line items consistently when creating a document.",
      inputSchema: {
        search: text(100).optional().describe("Matches the name and description."),
        include_inactive: z.boolean().optional().describe("Also return items the user has deactivated. Default false."),
      },
      annotations: READ,
    },
    guarded("list_products", async ({ search, include_inactive }: { search?: string; include_inactive?: boolean }) => {
      const pattern = search ? likePattern(search) : null
      const rows = await db
        .select()
        .from(products)
        .where(
          and(
            eq(products.user_id, user.id),
            include_inactive ? undefined : eq(products.is_active, true),
            pattern ? or(ilike(products.name, pattern), ilike(products.description, pattern)) : undefined
          )
        )
        .orderBy(asc(products.name), asc(products.id))
        .limit(200)
      return ok({ products: rows.map(productOut) })
    })
  )

  server.registerTool(
    "create_product",
    {
      title: "Create product or service",
      description: "Adds an item to the catalogue so it can be reused on documents.",
      inputSchema: {
        name: text(200).min(1),
        rate: rate.describe("Price per unit, in the user's default currency."),
        ...productFields,
      },
      annotations: CREATE,
    },
    guarded(
      "create_product",
      async (input: { name: string; rate: number; description?: string; unit?: string; tax_rate?: number; hsn_code?: string }) => {
        const id = await saveProductForUser(user.id, {
          name: input.name,
          description: input.description ?? null,
          unit: input.unit ?? "unit",
          rate: input.rate,
          tax_rate: input.tax_rate ?? 0,
          hsn_code: input.hsn_code ?? null,
        })
        return ok({ id, name: input.name.trim() })
      }
    )
  )

  server.registerTool(
    "update_product",
    {
      title: "Update product or service",
      description:
        "Changes a catalogue item. Only the fields you pass are changed. Documents already created keep the prices on their own line items.",
      inputSchema: {
        product_id: uuid("The product's id, from list_products."),
        name: text(200).min(1).optional(),
        rate: rate.optional(),
        ...productFields,
      },
      annotations: UPDATE,
    },
    guarded(
      "update_product",
      async ({
        product_id,
        ...patch
      }: {
        product_id: string
        name?: string
        rate?: number
        description?: string
        unit?: string
        tax_rate?: number
        hsn_code?: string
      }) => {
        const [existing] = await db
          .select()
          .from(products)
          .where(and(eq(products.id, product_id), eq(products.user_id, user.id)))
          .limit(1)
        if (!existing) return fail("Product not found")

        const id = await saveProductForUser(
          user.id,
          {
            name: patch.name ?? existing.name,
            description: patch.description ?? existing.description,
            unit: patch.unit ?? existing.unit,
            rate: patch.rate ?? existing.rate,
            tax_rate: patch.tax_rate ?? existing.tax_rate,
            hsn_code: patch.hsn_code ?? existing.hsn_code,
          },
          product_id
        )
        const [saved] = id
          ? await db.select().from(products).where(and(eq(products.id, id), eq(products.user_id, user.id))).limit(1)
          : []
        if (!saved) return fail("Product not found")
        return ok(productOut(saved))
      }
    )
  )
}
