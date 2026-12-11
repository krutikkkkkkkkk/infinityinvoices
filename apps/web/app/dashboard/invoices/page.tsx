import { Fragment } from "react"
import { getCurrentUser } from "@/lib/auth/server"
import { listDocuments } from "@/lib/document-list"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { HugeiconsIcon } from "@hugeicons/react"
import { FileImportIcon, Files01Icon, InvoiceIcon } from "@hugeicons/core-free-icons"
import Link from "next/link"
import type { Document } from "@/lib/types"
import { InvoiceFilters } from "@/components/dashboard/invoice-filters"
import { getProfile } from "@/lib/dashboard/overview"
import { resolveDateFilter } from "@/lib/date-range"
import { InvoiceListItem, InvoiceTableRow } from "@/components/dashboard/invoice-table-row"
import { ListPagination } from "@/components/dashboard/list-pagination"
import { ItemGroup, ItemSeparator } from "@/components/ui/item"

const PAGE_SIZE = 20

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string
    status?: string
    search?: string
    range?: string
    from?: string
    to?: string
    sort?: string
    order?: string
    tax?: string
  }>
}) {
  const params = await searchParams
  const page = Math.max(1, Number(params.page) || 1)
  const status = params.status || "all"
  const search = params.search || ""
  const sort = params.sort || "created_at"
  const order = params.order || "desc"
  const tax = params.tax || "all"

  const user = await getCurrentUser()

  if (!user) {
    return null
  }

  const profile = await getProfile(user.id)
  const fyStartMonth = profile?.financial_year_start || 4
  const { range, from, to } = resolveDateFilter(params, fyStartMonth)

  const { rows: invoices, total: count } = await listDocuments({
    userId: user.id,
    type: "invoice",
    status,
    search,
    from,
    to,
    sort,
    order,
    tax,
    page,
    pageSize: PAGE_SIZE,
  })

  const totalCount = count || 0
  const totalPages = Math.ceil(totalCount / PAGE_SIZE)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Invoices</h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            {totalCount} invoice{totalCount !== 1 ? "s" : ""} total
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Button asChild variant="outline">
            <Link href="/dashboard/invoices/import">
              <HugeiconsIcon icon={FileImportIcon} size={16} className="mr-2" />
              Import
            </Link>
          </Button>
          <Button asChild>
            <Link href="/dashboard/documents/new?type=invoice">
              <HugeiconsIcon icon={Files01Icon} size={16} className="mr-2" />
              New Invoice
            </Link>
          </Button>
        </div>
      </div>

      <InvoiceFilters
        status={status}
        search={search}
        range={range}
        from={from}
        fyStartMonth={fyStartMonth}
        to={to}
        sort={sort}
        order={order}
        tax={tax}
      />

      {/* The card is a size container: the list or the table is chosen by the room the card
          actually has, so it adapts to the sidebar opening and closing as well as to the screen. */}
      <Card className="@container py-1.5 md:py-6">
        <CardContent className="p-0">
          {invoices && invoices.length > 0 ? (
            <>
              <ItemGroup className="@3xl:hidden">
                {(invoices as Document[]).map((invoice, i) => (
                  <Fragment key={invoice.id}>
                    {i > 0 && <ItemSeparator />}
                    <InvoiceListItem invoice={invoice} />
                  </Fragment>
                ))}
              </ItemGroup>

              <div className="hidden @3xl:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Number</TableHead>
                      <TableHead>Client</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Issue Date</TableHead>
                      <TableHead className="hidden @4xl:table-cell">Due Date</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="w-12 text-right">
                        <span className="sr-only">Actions</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(invoices as Document[]).map((invoice) => (
                      <InvoiceTableRow key={invoice.id} invoice={invoice} />
                    ))}
                  </TableBody>
                </Table>
              </div>

              <ListPagination
                page={page}
                totalPages={totalPages}
                totalCount={totalCount}
                pageSize={PAGE_SIZE}
                hrefFor={(p) => buildPageUrl(params, p)}
              />
            </>
          ) : (
            <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
              <HugeiconsIcon icon={InvoiceIcon} size={48} className="text-muted-foreground/50 mb-4" />
              <h3 className="text-lg font-medium">
                {search || status !== "all" || from || to ? "No invoices match your filters" : "No invoices yet"}
              </h3>
              <p className="text-muted-foreground text-sm mt-1 mb-4">
                {search || status !== "all" || from || to
                  ? "Try adjusting your filters"
                  : "Create your first invoice to get started"}
              </p>
              {!(search || status !== "all" || from || to) && (
                <Button asChild>
                  <Link href="/dashboard/documents/new?type=invoice">
                    Create Invoice
                  </Link>
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function buildPageUrl(
  params: Record<string, string | undefined>,
  page: number
): string {
  const sp = new URLSearchParams()
  if (page > 1) sp.set("page", String(page))
  if (params.status && params.status !== "all") sp.set("status", params.status)
  if (params.search) sp.set("search", params.search)
  if (params.range) sp.set("range", params.range)
  else {
    if (params.from) sp.set("from", params.from)
    if (params.to) sp.set("to", params.to)
  }
  if (params.sort && params.sort !== "created_at") sp.set("sort", params.sort)
  if (params.order && params.order !== "desc") sp.set("order", params.order)
  if (params.tax && params.tax !== "all") sp.set("tax", params.tax)
  const qs = sp.toString()
  return `/dashboard/invoices${qs ? `?${qs}` : ""}`
}
