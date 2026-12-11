"use client"

import { TableCell, TableRow } from "@/components/ui/table"
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item"
import { StatusSelect } from "@/components/dashboard/status-select"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  MoreHorizontalIcon,
  PencilEdit01Icon,
  Copy01Icon,
  Download01Icon,
  Delete01Icon,
  InvoiceIcon,
} from "@hugeicons/core-free-icons"
import Link from "next/link"
import { useTransition } from "react"
import { duplicateDocument, deleteDocument } from "@/app/dashboard/documents/actions"
import { useRouter } from "next/navigation"
import type { Document } from "@/lib/types"
import { CURRENCIES } from "@/lib/types"
import { formatDate } from "@/lib/format"
import { getInvoiceBalance } from "@/lib/invoice-balance"
import { cn } from "@/lib/utils"

function formatCurrency(amount: number, currency: string) {
  const currencyData = CURRENCIES.find((c) => c.value === currency)
  const symbol = currencyData?.symbol || ""
  const formatted = amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return symbol + formatted
}

function useInvoiceRowActions(invoice: Document) {
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  const duplicate = () => {
    startTransition(async () => {
      try {
        await duplicateDocument(invoice.id)
      } catch {
        // handled by form
      }
    })
  }

  const remove = () => {
    startTransition(async () => {
      try {
        await deleteDocument(invoice.id)
        router.refresh()
      } catch {
        // handled by form
      }
    })
  }

  return { isPending, duplicate, remove }
}

function InvoiceRowMenu({
  invoice,
  onDuplicate,
  onDelete,
  className,
}: {
  invoice: Document
  onDuplicate: () => void
  onDelete: () => void
  className?: string
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className={cn("h-8 w-8", className)}>
          <HugeiconsIcon icon={MoreHorizontalIcon} size={16} />
          <span className="sr-only">Actions for {invoice.number}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link href={`/dashboard/documents/${invoice.id}`}>
            <HugeiconsIcon icon={PencilEdit01Icon} size={14} className="mr-2" />
            Edit
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/dashboard/documents/${invoice.id}?tab=preview`}>
            <HugeiconsIcon icon={InvoiceIcon} size={14} className="mr-2" />
            Preview
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onDuplicate}>
          <HugeiconsIcon icon={Copy01Icon} size={14} className="mr-2" />
          Duplicate
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/api/documents/pdf?id=${invoice.id}`} target="_blank" rel="noopener">
            <HugeiconsIcon icon={Download01Icon} size={14} className="mr-2" />
            Download PDF
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onDelete} className="text-destructive focus:text-destructive">
          <HugeiconsIcon icon={Delete01Icon} size={14} className="mr-2" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** One invoice as a table row, for containers wide enough to show the columns. */
export function InvoiceTableRow({ invoice }: { invoice: Document }) {
  const { isPending, duplicate, remove } = useInvoiceRowActions(invoice)
  const balance = getInvoiceBalance(invoice)

  return (
    <TableRow className={isPending ? "opacity-50" : ""}>
      <TableCell className="font-medium">
        <Link
          href={`/dashboard/documents/${invoice.id}`}
          className="hover:underline"
        >
          {invoice.number}
        </Link>
      </TableCell>
      <TableCell className="max-w-56 truncate">{invoice.client_name || "-"}</TableCell>
      <TableCell>
        <StatusSelect documentId={invoice.id} currentStatus={invoice.status} compact />
      </TableCell>
      <TableCell>
        {formatDate(invoice.issue_date)}
      </TableCell>
      <TableCell className="hidden @4xl:table-cell">
        {formatDate(invoice.due_date)}
      </TableCell>
      <TableCell className="text-right">
        <div>{formatCurrency(Number(invoice.grand_total), invoice.currency)}</div>
        {balance.isPartial && invoice.status !== "cancelled" && (
          <div className="text-xs text-muted-foreground">{formatCurrency(balance.remaining, invoice.currency)} due</div>
        )}
      </TableCell>
      <TableCell className="text-right">
        <InvoiceRowMenu invoice={invoice} onDuplicate={duplicate} onDelete={remove} />
      </TableCell>
    </TableRow>
  )
}

/** The same invoice as a stacked list item, for phones and other narrow containers. */
export function InvoiceListItem({ invoice }: { invoice: Document }) {
  const { isPending, duplicate, remove } = useInvoiceRowActions(invoice)
  const balance = getInvoiceBalance(invoice)

  return (
    <Item size="sm" role="listitem" className={cn("flex-nowrap items-start gap-2 rounded-none px-3", isPending && "opacity-50")}>
      <ItemContent className="min-w-0 gap-0.5">
        <ItemTitle className="w-full">
          <Link href={`/dashboard/documents/${invoice.id}`} className="truncate hover:underline">
            {invoice.client_name || invoice.number}
          </Link>
        </ItemTitle>
        {invoice.client_name && <ItemDescription className="truncate text-xs">{invoice.number}</ItemDescription>}
        <ItemDescription className="truncate text-xs">
          {invoice.due_date ? `Due ${formatDate(invoice.due_date)}` : `Issued ${formatDate(invoice.issue_date)}`}
        </ItemDescription>
      </ItemContent>
      <ItemContent className="items-end gap-1.5">
        <div className="text-right">
          <p className="font-medium tabular-nums">{formatCurrency(Number(invoice.grand_total), invoice.currency)}</p>
          {balance.isPartial && invoice.status !== "cancelled" && (
            <p className="text-xs text-muted-foreground tabular-nums">{formatCurrency(balance.remaining, invoice.currency)} due</p>
          )}
        </div>
        <StatusSelect documentId={invoice.id} currentStatus={invoice.status} compact />
      </ItemContent>
      <ItemActions>
        <InvoiceRowMenu invoice={invoice} onDuplicate={duplicate} onDelete={remove} className="size-9 -mr-1.5" />
      </ItemActions>
    </Item>
  )
}
