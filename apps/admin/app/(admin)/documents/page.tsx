import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  File01Icon,
  FileValidationIcon,
  Invoice01Icon,
  MoneyBag02Icon,
  Search01Icon,
} from "@hugeicons/core-free-icons"
import {
  and,
  authUsers,
  count,
  db,
  desc,
  documents,
  eq,
  gte,
  ilike,
  notInArray,
  or,
  profiles,
  sum,
} from "@infinity/db"
import { requireAdmin } from "@/lib/admin"
import { formatDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { PageHeader } from "@/components/admin/page-header"
import { StatCard, StatGrid } from "@/components/admin/stat-card"
import { StatusBadge } from "@/components/admin/badges"
import { EmptyRow, SectionCard, TABLE_EDGE } from "@/components/admin/section-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

const PAGE_SIZE = 25

const TYPES = [
  { value: undefined, label: "All" },
  { value: "invoice", label: "Invoices" },
  { value: "quotation", label: "Quotations" },
] as const

const STATUSES = ["draft", "sent", "paid", "overdue", "cancelled"] as const
type Status = (typeof STATUSES)[number]
type DocType = "invoice" | "quotation"

type Params = { q?: string; type?: string; status?: string; page?: string }

function formatAmount(value: number | string | null, currency: string) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: currency || "INR",
    maximumFractionDigits: 2,
  }).format(Number(value) || 0)
}

/** Pill-shaped segmented links, matching the plan filter on the Users page. */
function FilterLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
        active && "bg-card text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.06)]"
      )}
    >
      {children}
    </Link>
  )
}

export default async function AdminDocumentsPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireAdmin()
  const params = await searchParams

  const type = params.type === "invoice" || params.type === "quotation" ? (params.type as DocType) : undefined
  const status = STATUSES.includes(params.status as Status) ? (params.status as Status) : undefined
  const search = params.q?.trim()
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1)

  // Escape LIKE wildcards so a search for "50%" matches literally
  const pattern = search ? `%${search.replace(/[\\%_]/g, "\\$&")}%` : null
  const searchFilter = pattern
    ? or(
        ilike(documents.number, pattern),
        ilike(documents.client_name, pattern),
        ilike(documents.client_email, pattern),
        ilike(authUsers.email, pattern),
        ilike(profiles.company_name, pattern)
      )
    : undefined
  const typeFilter = type ? eq(documents.type, type) : undefined
  const statusFilter = status ? eq(documents.status, status) : undefined
  const listFilter = and(searchFilter, typeFilter, statusFilter)
  // Search reaches into the owner's email and company, so the list, count and status queries all join them

  const startOfMonth = new Date()
  startOfMonth.setUTCDate(1)
  startOfMonth.setUTCHours(0, 0, 0, 0)

  // Drafts and cancelled invoices aren't money anyone was billed
  const billedInvoices = and(eq(documents.type, "invoice"), notInArray(documents.status, ["draft", "cancelled"]))

  const [rows, [filteredCount], statusCounts, typeCounts, [thisMonth], byCurrency] = await Promise.all([
    db
      .select({
        id: documents.id,
        user_id: documents.user_id,
        type: documents.type,
        number: documents.number,
        client_name: documents.client_name,
        client_email: documents.client_email,
        grand_total: documents.grand_total,
        amount_paid: documents.amount_paid,
        currency: documents.currency,
        status: documents.status,
        issue_date: documents.issue_date,
        due_date: documents.due_date,
        owner_email: authUsers.email,
        owner_name: authUsers.name,
        company_name: profiles.company_name,
      })
      .from(documents)
      .leftJoin(authUsers, eq(authUsers.id, documents.user_id))
      .leftJoin(profiles, eq(profiles.id, documents.user_id))
      .where(listFilter)
      .orderBy(desc(documents.created_at))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db
      .select({ value: count() })
      .from(documents)
      .leftJoin(authUsers, eq(authUsers.id, documents.user_id))
      .leftJoin(profiles, eq(profiles.id, documents.user_id))
      .where(listFilter),
    // Status chip counts follow the search and type, not the status itself
    db
      .select({ status: documents.status, value: count() })
      .from(documents)
      .leftJoin(authUsers, eq(authUsers.id, documents.user_id))
      .leftJoin(profiles, eq(profiles.id, documents.user_id))
      .where(and(searchFilter, typeFilter))
      .groupBy(documents.status),
    // Platform-wide figures for the stat cards
    db
      .select({ type: documents.type, status: documents.status, value: count() })
      .from(documents)
      .groupBy(documents.type, documents.status),
    db.select({ value: count() }).from(documents).where(gte(documents.created_at, startOfMonth.toISOString())),
    db
      .select({
        currency: documents.currency,
        invoices: count(),
        billed: sum(documents.grand_total),
        collected: sum(documents.amount_paid),
        credited: sum(documents.credit_total),
      })
      .from(documents)
      .where(billedInvoices)
      .groupBy(documents.currency)
      .orderBy(desc(sum(documents.grand_total))),
  ])

  const total = filteredCount?.value ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const countOf = (docType?: DocType, docStatus?: Status) =>
    typeCounts
      .filter((row) => (!docType || row.type === docType) && (!docStatus || row.status === docStatus))
      .reduce((n, row) => n + row.value, 0)

  const allDocuments = countOf()
  const invoiceCount = countOf("invoice")
  const quotationCount = countOf("quotation")
  const paidInvoices = countOf("invoice", "paid")
  const overdueInvoices = countOf("invoice", "overdue")
  const draftQuotations = countOf("quotation", "draft")
  const statusTotal = statusCounts.reduce((n, row) => n + row.value, 0)

  const currencies = byCurrency.map((row) => {
    const billed = Number(row.billed) || 0
    const collected = Number(row.collected) || 0
    const credited = Number(row.credited) || 0
    return { ...row, billed, collected, outstanding: Math.max(0, billed - collected - credited) }
  })
  const top = currencies[0]
  const today = new Date().toISOString().slice(0, 10)

  const href = (next: Partial<Params>) => {
    const merged: Params = { q: params.q, type, status, ...next }
    const qs = new URLSearchParams()
    for (const [key, value] of Object.entries(merged)) {
      if (value && !(key === "page" && value === "1")) qs.set(key, value)
    }
    const s = qs.toString()
    return s ? `/documents?${s}` : "/documents"
  }

  const filtered = Boolean(search || type || status)

  return (
    <>
      <PageHeader title="Documents" description="Invoices and quotations across all users" />

      <StatGrid>
        <StatCard
          icon={File01Icon}
          label="Documents"
          value={allDocuments.toLocaleString()}
          hint={`+${(thisMonth?.value ?? 0).toLocaleString()} this month`}
        />
        <StatCard
          icon={Invoice01Icon}
          label="Invoices"
          value={invoiceCount.toLocaleString()}
          hint={`${paidInvoices.toLocaleString()} paid · ${overdueInvoices.toLocaleString()} overdue`}
        />
        <StatCard
          icon={FileValidationIcon}
          label="Quotations"
          value={quotationCount.toLocaleString()}
          hint={`${draftQuotations.toLocaleString()} in draft`}
        />
        <StatCard
          icon={MoneyBag02Icon}
          label="Outstanding"
          value={top ? formatAmount(top.outstanding, top.currency) : formatAmount(0, "INR")}
          hint={
            currencies.length > 1
              ? `In ${top.currency} · ${currencies.length - 1} more ${currencies.length === 2 ? "currency" : "currencies"} below`
              : "Billed but not yet collected"
          }
        />
      </StatGrid>

      {currencies.length > 0 && (
        <SectionCard title="Value by currency" description="Sent, paid and overdue invoices. Currencies are never added together.">
          <Table className={TABLE_EDGE}>
            <TableHeader>
              <TableRow>
                <TableHead>Currency</TableHead>
                <TableHead className="text-right">Invoices</TableHead>
                <TableHead className="text-right">Billed</TableHead>
                <TableHead className="text-right">Collected</TableHead>
                <TableHead className="text-right">Outstanding</TableHead>
                <TableHead className="hidden w-40 md:table-cell">Collection rate</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {currencies.map((row) => {
                const share = row.billed > 0 ? Math.min(100, Math.round((row.collected / row.billed) * 100)) : 0
                return (
                  <TableRow key={row.currency}>
                    <TableCell className="font-medium">{row.currency}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.invoices.toLocaleString()}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatAmount(row.billed, row.currency)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatAmount(row.collected, row.currency)}</TableCell>
                    <TableCell
                      className={cn("text-right font-medium tabular-nums", row.outstanding > 0 && "text-warning")}
                    >
                      {formatAmount(row.outstanding, row.currency)}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                          <div className="h-full rounded-full bg-success" style={{ width: `${share}%` }} />
                        </div>
                        <span className="w-9 text-right text-xs text-muted-foreground tabular-nums">{share}%</span>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </SectionCard>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <form className="relative w-full lg:max-w-xs">
          {type && <input type="hidden" name="type" value={type} />}
          {status && <input type="hidden" name="status" value={status} />}
          <HugeiconsIcon
            icon={Search01Icon}
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            name="q"
            type="search"
            placeholder="Number, client, user email or company…"
            defaultValue={params.q}
            aria-label="Search documents"
            className="h-9 rounded-full bg-card pl-9"
          />
        </form>
        <nav aria-label="Filter by type" className="flex gap-1 self-start rounded-full bg-muted p-1">
          {TYPES.map((item) => (
            <FilterLink key={item.label} href={href({ type: item.value, page: undefined })} active={type === item.value}>
              {item.label}
            </FilterLink>
          ))}
        </nav>
      </div>

      <SectionCard
        title={`${total.toLocaleString()} ${total === 1 ? "document" : "documents"}`}
        description={filtered ? "Matching your filters" : "Newest first"}
        action={
          filtered && (
            <Button asChild variant="outline" size="sm">
              <Link href="/documents">Clear filters</Link>
            </Button>
          )
        }
      >
        <nav
          aria-label="Filter by status"
          className="flex gap-1 overflow-x-auto border-b px-3 py-2 sm:px-4 [scrollbar-width:none]"
        >
          <FilterLink href={href({ status: undefined, page: undefined })} active={!status}>
            All <span className="text-xs tabular-nums opacity-60">{statusTotal}</span>
          </FilterLink>
          {STATUSES.map((value) => (
            <FilterLink key={value} href={href({ status: value, page: undefined })} active={status === value}>
              <span className="capitalize">{value}</span>
              <span className="text-xs tabular-nums opacity-60">
                {statusCounts.find((row) => row.status === value)?.value ?? 0}
              </span>
            </FilterLink>
          ))}
        </nav>

        <Table className={TABLE_EDGE}>
          <TableHeader>
            <TableRow>
              <TableHead>Document</TableHead>
              <TableHead>User</TableHead>
              <TableHead className="hidden md:table-cell">Client</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden lg:table-cell">Issued</TableHead>
              <TableHead className="hidden lg:table-cell">Due</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length > 0 ? (
              rows.map((doc) => {
                const grandTotal = Number(doc.grand_total) || 0
                const paid = Number(doc.amount_paid) || 0
                const partlyPaid = doc.type === "invoice" && paid > 0 && paid < grandTotal
                const pastDue =
                  doc.type === "invoice" &&
                  !!doc.due_date &&
                  doc.due_date < today &&
                  doc.status !== "paid" &&
                  doc.status !== "cancelled" &&
                  doc.status !== "draft"

                return (
                  <TableRow key={doc.id}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
                          <HugeiconsIcon
                            icon={doc.type === "invoice" ? Invoice01Icon : FileValidationIcon}
                            size={14}
                            aria-hidden
                          />
                        </span>
                        <div className="min-w-0">
                          <p className="font-medium tabular-nums">{doc.number || "Draft"}</p>
                          <p className="text-xs capitalize text-muted-foreground">{doc.type}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="max-w-56">
                      <Link
                        href={`/users/${doc.user_id}`}
                        className="block truncate font-medium underline-offset-4 hover:underline"
                      >
                        {doc.company_name || doc.owner_name || doc.owner_email?.split("@")[0] || "Unknown user"}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">{doc.owner_email ?? "Account deleted"}</p>
                    </TableCell>
                    <TableCell className="hidden max-w-56 md:table-cell">
                      <p className="truncate">{doc.client_name || "—"}</p>
                      {doc.client_email && (
                        <p className="truncate text-xs text-muted-foreground">{doc.client_email}</p>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <p className="font-medium tabular-nums">{formatAmount(grandTotal, doc.currency)}</p>
                      {partlyPaid && (
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {formatAmount(paid, doc.currency)} paid
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={doc.status} />
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground tabular-nums lg:table-cell">
                      {formatDate(doc.issue_date)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "hidden tabular-nums lg:table-cell",
                        pastDue ? "font-medium text-destructive" : "text-muted-foreground"
                      )}
                    >
                      {doc.type === "invoice" ? formatDate(doc.due_date) : "—"}
                    </TableCell>
                  </TableRow>
                )
              })
            ) : (
              <EmptyRow colSpan={7}>
                {filtered ? "No documents match these filters." : "No documents yet."}
              </EmptyRow>
            )}
          </TableBody>
        </Table>

        {pageCount > 1 && (
          <div className="flex items-center justify-between gap-3 border-t px-4 py-3 text-sm sm:px-5">
            <p className="text-muted-foreground tabular-nums">
              {((page - 1) * PAGE_SIZE + 1).toLocaleString()}–{Math.min(page * PAGE_SIZE, total).toLocaleString()} of{" "}
              {total.toLocaleString()}
            </p>
            <div className="flex gap-2">
              {page > 1 ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={href({ page: String(page - 1) })}>
                    <HugeiconsIcon icon={ArrowLeft01Icon} size={14} />
                    Previous
                  </Link>
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  <HugeiconsIcon icon={ArrowLeft01Icon} size={14} />
                  Previous
                </Button>
              )}
              {page < pageCount ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={href({ page: String(page + 1) })}>
                    Next
                    <HugeiconsIcon icon={ArrowRight01Icon} size={14} />
                  </Link>
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  Next
                  <HugeiconsIcon icon={ArrowRight01Icon} size={14} />
                </Button>
              )}
            </div>
          </div>
        )}
      </SectionCard>
    </>
  )
}
