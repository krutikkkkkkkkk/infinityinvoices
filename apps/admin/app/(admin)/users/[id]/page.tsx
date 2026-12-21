import Link from "next/link"
import { notFound } from "next/navigation"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  ArrowLeft01Icon,
  File01Icon,
  Invoice01Icon,
  MoneyReceive01Icon,
  FileValidationIcon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons"
import {
  and,
  authUsers,
  clients,
  count,
  db,
  desc,
  documents,
  eq,
  notInArray,
  profiles,
  subscriptions,
  sum,
  usageTracking,
} from "@infinity/db"
import { requireAdmin } from "@/lib/admin"
import { formatDate, taxIdLabel } from "@/lib/format"
import { PageHeader } from "@/components/admin/page-header"
import { StatCard, StatGrid } from "@/components/admin/stat-card"
import { PlanBadge, StatusBadge, ToneBadge } from "@/components/admin/badges"
import { EmptyRow, SectionCard, TABLE_EDGE } from "@/components/admin/section-card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { UserActionsCell } from "../user-actions-cell"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function formatAmount(value: number | string | null, currency: string) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: currency || "INR",
    maximumFractionDigits: 2,
  }).format(Number(value) || 0)
}

/** "INR 1,200 · USD 40": totals in different currencies are never added together. */
function formatTotals(rows: { currency: string; value: string | number | null }[]) {
  const nonZero = rows.filter((row) => Number(row.value) > 0)
  if (!nonZero.length) return formatAmount(0, rows[0]?.currency ?? "INR")
  return nonZero.map((row) => formatAmount(row.value, row.currency)).join(" · ")
}

function DetailList({ items }: { items: [label: string, value: React.ReactNode][] }) {
  return (
    <dl className="divide-y">
      {items.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-4 px-4 py-3 text-sm sm:px-5">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="min-w-0 break-words">{value ?? <span className="text-muted-foreground">—</span>}</dd>
        </div>
      ))}
    </dl>
  )
}

export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin()
  const { id } = await params
  if (!UUID.test(id)) notFound()

  const [user] = await db
    .select({
      id: authUsers.id,
      email: authUsers.email,
      name: authUsers.name,
      email_verified: authUsers.emailVerified,
      banned: authUsers.banned,
      created_at: authUsers.createdAt,
      updated_at: authUsers.updatedAt,
    })
    .from(authUsers)
    .where(eq(authUsers.id, id))
    .limit(1)

  if (!user) notFound()

  // Drafts and cancelled invoices aren't money the user billed
  const billedInvoices = and(
    eq(documents.user_id, id),
    eq(documents.type, "invoice"),
    notInArray(documents.status, ["draft", "cancelled"])
  )

  const [
    [profile],
    [subscription],
    documentCounts,
    [clientCount],
    billedByCurrency,
    recentDocuments,
    usage,
  ] = await Promise.all([
    db.select().from(profiles).where(eq(profiles.id, id)).limit(1),
    db.select().from(subscriptions).where(eq(subscriptions.user_id, id)).limit(1),
    db
      .select({ type: documents.type, value: count() })
      .from(documents)
      .where(eq(documents.user_id, id))
      .groupBy(documents.type),
    db.select({ value: count() }).from(clients).where(eq(clients.user_id, id)),
    db
      .select({ currency: documents.currency, billed: sum(documents.grand_total), collected: sum(documents.amount_paid) })
      .from(documents)
      .where(billedInvoices)
      .groupBy(documents.currency),
    db
      .select({
        id: documents.id,
        type: documents.type,
        number: documents.number,
        client_name: documents.client_name,
        grand_total: documents.grand_total,
        currency: documents.currency,
        status: documents.status,
        created_at: documents.created_at,
      })
      .from(documents)
      .where(eq(documents.user_id, id))
      .orderBy(desc(documents.created_at))
      .limit(25),
    db
      .select()
      .from(usageTracking)
      .where(eq(usageTracking.user_id, id))
      .orderBy(desc(usageTracking.month_year))
      .limit(6),
  ])

  const invoiceCount = documentCounts.find((row) => row.type === "invoice")?.value ?? 0
  const quotationCount = documentCounts.find((row) => row.type === "quotation")?.value ?? 0
  const plan = subscription?.plan
  const isPro = plan === "pro" || plan === "lifetime"

  // Only whether each method is set up: account numbers stay out of the admin console
  const paymentMethods = [
    profile?.upi_id && "UPI",
    profile?.paypal_email && "PayPal",
    profile?.bank_account_number && "Bank transfer",
  ].filter(Boolean) as string[]

  return (
    <>
      <Link
        href="/users"
        className="-mb-2 inline-flex items-center gap-1.5 self-start text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <HugeiconsIcon icon={ArrowLeft01Icon} size={16} />
        All users
      </Link>

      <PageHeader
        title={profile?.company_name || profile?.full_name || user.name || user.email}
        description={`${user.email} · Joined ${formatDate(user.created_at)}`}
      >
        <div className="flex items-center gap-2">
          <PlanBadge plan={plan} />
          {user.banned && <ToneBadge tone="critical">Banned</ToneBadge>}
          <UserActionsCell userId={user.id} isPro={isPro} />
        </div>
      </PageHeader>

      <StatGrid>
        <StatCard
          icon={File01Icon}
          label="Documents"
          value={(invoiceCount + quotationCount).toLocaleString()}
          hint={`${invoiceCount.toLocaleString()} invoices · ${quotationCount.toLocaleString()} quotations`}
        />
        <StatCard icon={UserGroupIcon} label="Clients" value={(clientCount?.value ?? 0).toLocaleString()} />
        <StatCard
          icon={Invoice01Icon}
          label="Billed"
          value={formatTotals(billedByCurrency.map((row) => ({ currency: row.currency, value: row.billed })))}
          hint="Sent, paid and overdue invoices"
        />
        <StatCard
          icon={MoneyReceive01Icon}
          label="Collected"
          value={formatTotals(billedByCurrency.map((row) => ({ currency: row.currency, value: row.collected })))}
          hint="Payments recorded on invoices"
        />
      </StatGrid>

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard title="Account">
          <DetailList
            items={[
              ["Email", user.email],
              ["Name", user.name || profile?.full_name],
              [
                "Email verified",
                user.email_verified ? <ToneBadge tone="good">Verified</ToneBadge> : <ToneBadge>Not verified</ToneBadge>,
              ],
              ["Joined", formatDate(user.created_at)],
              ["Last updated", formatDate(user.updated_at)],
              ["User ID", <code key="id" className="font-mono text-xs">{user.id}</code>],
            ]}
          />
        </SectionCard>

        <SectionCard title="Subscription">
          <DetailList
            items={[
              ["Plan", <PlanBadge key="plan" plan={plan} />],
              ["Status", subscription ? <StatusBadge status={subscription.status} /> : "No subscription record"],
              ["Billing", subscription?.billing_interval ? `Every ${subscription.billing_interval}` : null],
              ["Started", subscription ? formatDate(subscription.current_period_start ?? subscription.created_at) : null],
              [
                plan === "lifetime" ? "Ends" : subscription?.cancel_at_period_end ? "Cancels on" : "Renews",
                plan === "lifetime" ? "Never" : subscription ? formatDate(subscription.current_period_end) : null,
              ],
              ["Dodo customer", subscription?.dodo_customer_id && <code className="font-mono text-xs">{subscription.dodo_customer_id}</code>],
            ]}
          />
        </SectionCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard
          title="Business profile"
          description={profile ? undefined : "Not set up yet: the user hasn't opened the dashboard"}
        >
          {profile && (
            <DetailList
              items={[
                ["Company", profile.company_name],
                ["Contact name", profile.full_name],
                ["Business email", profile.email],
                ["Phone", profile.phone],
                ["Address", profile.company_address && <span className="whitespace-pre-line">{profile.company_address}</span>],
                [taxIdLabel(profile.gst_id, profile.default_currency), profile.gst_id],
                ["Currency", profile.default_currency],
                ["Invoice prefix", profile.invoice_prefix || "None"],
                ["Payment methods", paymentMethods.length ? paymentMethods.join(", ") : null],
              ]}
            />
          )}
        </SectionCard>

        <SectionCard title="Monthly usage" description="Last 6 months with activity">
          <Table className={TABLE_EDGE}>
            <TableHeader>
              <TableRow>
                <TableHead>Month</TableHead>
                <TableHead className="text-right">Invoices</TableHead>
                <TableHead className="text-right">Quotations</TableHead>
                <TableHead className="text-right">Emails</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {usage.length > 0 ? (
                usage.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium tabular-nums">{row.month_year}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.invoices_created}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.quotations_created}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.emails_sent}</TableCell>
                  </TableRow>
                ))
              ) : (
                <EmptyRow colSpan={4}>No usage recorded yet</EmptyRow>
              )}
            </TableBody>
          </Table>
        </SectionCard>
      </div>

      <SectionCard title="Recent documents" description="Latest 25">
        <Table className={TABLE_EDGE}>
          <TableHeader>
            <TableRow>
              <TableHead>Document</TableHead>
              <TableHead>Client</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Created</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {recentDocuments.length > 0 ? (
              recentDocuments.map((document) => (
                <TableRow key={document.id}>
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
                        <HugeiconsIcon
                          icon={document.type === "invoice" ? Invoice01Icon : FileValidationIcon}
                          size={14}
                          aria-hidden
                        />
                      </span>
                      <div>
                        <p className="font-medium">{document.number || "Draft"}</p>
                        <p className="text-xs capitalize text-muted-foreground">{document.type}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>{document.client_name || "—"}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatAmount(document.grand_total, document.currency)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={document.status} />
                  </TableCell>
                  <TableCell className="text-muted-foreground tabular-nums">{formatDate(document.created_at)}</TableCell>
                </TableRow>
              ))
            ) : (
              <EmptyRow colSpan={5}>No documents yet</EmptyRow>
            )}
          </TableBody>
        </Table>
      </SectionCard>
    </>
  )
}
