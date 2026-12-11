import { getCurrentUser } from "@/lib/auth/server"
import { listDocuments } from "@/lib/document-list"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { HugeiconsIcon } from "@hugeicons/react"
import { Files01Icon, InvoiceIcon } from "@hugeicons/core-free-icons"
import Link from "next/link"
import { Document, CURRENCIES } from "@/lib/types"
import { InvoiceFilters } from "@/components/dashboard/invoice-filters"
import { getProfile } from "@/lib/dashboard/overview"
import { resolveDateFilter } from "@/lib/date-range"
import { formatDate } from "@/lib/format"
import { ListPagination } from "@/components/dashboard/list-pagination"
import { Item, ItemContent, ItemDescription, ItemGroup, ItemSeparator, ItemTitle } from "@/components/ui/item"

const PAGE_SIZE = 20

function formatCurrency(amount: number, currency: string) {
  const currencyData = CURRENCIES.find((c) => c.value === currency)
  return `${currencyData?.symbol || ""}${amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function getStatusBadge(status: string) {
  const variants: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
    draft: "secondary",
    sent: "default",
    paid: "default",
    overdue: "destructive",
    cancelled: "outline",
  }
  return (
    <Badge variant={variants[status] || "secondary"} className="capitalize">
      {status}
    </Badge>
  )
}

export default async function QuotationsPage({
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
  }>
}) {
  const params = await searchParams
  const page = Math.max(1, Number(params.page) || 1)
  const status = params.status || "all"
  const search = params.search || ""
  const sort = params.sort || "created_at"
  const order = params.order || "desc"

  const user = await getCurrentUser()

  if (!user) {
    return null
  }

  const profile = await getProfile(user.id)
  const fyStartMonth = profile?.financial_year_start || 4
  const { range, from, to } = resolveDateFilter(params, fyStartMonth)

  const { rows: quotations, total: count } = await listDocuments({
    userId: user.id,
    type: "quotation",
    status,
    search,
    from,
    to,
    sort,
    order,
    page,
    pageSize: PAGE_SIZE,
  })

  const totalCount = count || 0
  const totalPages = Math.ceil(totalCount / PAGE_SIZE)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Quotations</h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            {totalCount} quotation{totalCount !== 1 ? "s" : ""} total
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard/documents/new?type=quotation">
            <HugeiconsIcon icon={Files01Icon} size={16} className="mr-2" />
            New Quotation
          </Link>
        </Button>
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
      />

      <Card className="@container py-1.5 md:py-6">
        <CardContent className="p-0">
          {quotations && quotations.length > 0 ? (
            <>
              <ItemGroup className="@2xl:hidden">
                {(quotations as Document[]).map((quotation, i) => (
                  <div key={quotation.id} role="listitem">
                    {i > 0 && <ItemSeparator />}
                    <Item size="sm" className="rounded-none px-3" asChild>
                      <Link href={`/dashboard/documents/${quotation.id}`}>
                        <ItemContent className="min-w-0">
                          <ItemTitle className="w-full">
                            <span className="truncate">{quotation.client_name || quotation.number}</span>
                          </ItemTitle>
                          <ItemDescription className="text-xs">
                            <span className="whitespace-nowrap">{quotation.number}</span>
                            {quotation.due_date && (
                              <span className="whitespace-nowrap"> · Valid until {formatDate(quotation.due_date)}</span>
                            )}
                          </ItemDescription>
                        </ItemContent>
                        <ItemContent className="items-end">
                          <span className="font-medium tabular-nums">
                            {formatCurrency(Number(quotation.grand_total), quotation.currency)}
                          </span>
                          {getStatusBadge(quotation.status)}
                        </ItemContent>
                      </Link>
                    </Item>
                  </div>
                ))}
              </ItemGroup>

              <div className="hidden @2xl:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Number</TableHead>
                      <TableHead>Client</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="hidden @4xl:table-cell">Issue Date</TableHead>
                      <TableHead>Valid Until</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(quotations as Document[]).map((quotation) => (
                      <TableRow key={quotation.id}>
                        <TableCell className="font-medium">
                          <Link
                            href={`/dashboard/documents/${quotation.id}`}
                            className="hover:underline"
                          >
                            {quotation.number}
                          </Link>
                        </TableCell>
                        <TableCell className="max-w-56 truncate">{quotation.client_name || "-"}</TableCell>
                        <TableCell>{getStatusBadge(quotation.status)}</TableCell>
                        <TableCell className="hidden @4xl:table-cell">
                          {formatDate(quotation.issue_date)}
                        </TableCell>
                        <TableCell>
                          {formatDate(quotation.due_date)}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(Number(quotation.grand_total), quotation.currency)}
                        </TableCell>
                      </TableRow>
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
                {search || status !== "all" || from || to ? "No quotations match your filters" : "No quotations yet"}
              </h3>
              <p className="text-muted-foreground text-sm mt-1 mb-4">
                {search || status !== "all" || from || to
                  ? "Try adjusting your filters"
                  : "Create your first quotation to get started"}
              </p>
              {!(search || status !== "all" || from || to) && (
                <Button asChild>
                  <Link href="/dashboard/documents/new?type=quotation">
                    Create Quotation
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
  const qs = sp.toString()
  return `/dashboard/quotations${qs ? `?${qs}` : ""}`
}
