import Link from "next/link"
import { Button } from "@/components/ui/button"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
} from "@/components/ui/pagination"

interface ListPaginationProps {
  page: number
  totalPages: number
  totalCount: number
  pageSize: number
  /** Builds the link for a page, keeping the list's current filters. */
  hrefFor: (page: number) => string
}

/**
 * Footer for paged lists. Phones get Previous / "Page x of y" / Next; from `sm` up the
 * numbered pages are shown as well.
 */
export function ListPagination({ page, totalPages, totalCount, pageSize, hrefFor }: ListPaginationProps) {
  if (totalPages <= 1) return null

  const offset = (page - 1) * pageSize

  return (
    <div className="flex flex-col items-center gap-3 border-t px-3 py-3 sm:flex-row sm:justify-between sm:px-4">
      <p className="text-xs text-muted-foreground tabular-nums sm:text-sm">
        Showing {offset + 1}-{Math.min(offset + pageSize, totalCount)} of {totalCount}
      </p>
      <Pagination className="mx-0 w-full justify-between sm:w-auto sm:justify-center">
        <PaginationContent className="w-full justify-between gap-1 sm:w-auto sm:justify-start sm:gap-2">
          <PaginationItem>
            <StepLink href={page > 1 ? hrefFor(page - 1) : null}>Previous</StepLink>
          </PaginationItem>
          <PaginationItem className="text-xs text-muted-foreground tabular-nums sm:hidden">
            Page {page} of {totalPages}
          </PaginationItem>
          {pageNumbers(page, totalPages).map((p, i) =>
            p === "..." ? (
              <PaginationItem key={`ellipsis-${i}`} className="hidden sm:block">
                <PaginationEllipsis className="size-8" />
              </PaginationItem>
            ) : (
              <PaginationItem key={p} className="hidden sm:block">
                <Button variant={p === page ? "default" : "outline"} size="sm" className="size-8 p-0" asChild>
                  <Link href={hrefFor(p)} aria-current={p === page ? "page" : undefined}>
                    {p}
                  </Link>
                </Button>
              </PaginationItem>
            )
          )}
          <PaginationItem>
            <StepLink href={page < totalPages ? hrefFor(page + 1) : null}>Next</StepLink>
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  )
}

function StepLink({ href, children }: { href: string | null; children: React.ReactNode }) {
  if (!href) {
    return (
      <Button variant="outline" size="sm" disabled>
        {children}
      </Button>
    )
  }
  return (
    <Button variant="outline" size="sm" asChild>
      <Link href={href}>{children}</Link>
    </Button>
  )
}

function pageNumbers(current: number, total: number): (number | "...")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)

  const pages: (number | "...")[] = [1]
  if (current > 3) pages.push("...")

  const start = Math.max(2, current - 1)
  const end = Math.min(total - 1, current + 1)
  for (let i = start; i <= end; i++) pages.push(i)

  if (current < total - 2) pages.push("...")
  pages.push(total)
  return pages
}
