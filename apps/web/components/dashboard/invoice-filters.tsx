"use client"

import { useRouter, usePathname } from "next/navigation"
import { useCallback, useMemo, useState, useTransition } from "react"
import { SlidersHorizontalIcon } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import { cn } from "@/lib/utils"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { DATE_PRESETS, getDatePresets } from "@/lib/date-range"

interface InvoiceFiltersProps {
  status: string
  search: string
  /** Active date preset key, or "" for explicit from/to dates. */
  range: string
  /** Resolved dates — from the preset when one is active. */
  from: string
  to: string
  sort: string
  order: string
  /** Omit to hide the tax filter (e.g. quotations). */
  tax?: string
  /** Month (1-12) the user's financial year starts, for the FY presets. */
  fyStartMonth?: number
}

export function InvoiceFilters({ status, search, range, from, to, sort, order, tax, fyStartMonth = 4 }: InvoiceFiltersProps) {
  const router = useRouter()
  const pathname = usePathname()
  const [isPending, startTransition] = useTransition()
  const [searchValue, setSearchValue] = useState(search)
  const presets = useMemo(() => getDatePresets(fyStartMonth), [fyStartMonth])
  const dateValue = range || (from || to ? "custom" : "all")

  const updateFilters = useCallback(
    (updates: Record<string, string>) => {
      const params = new URLSearchParams()

      const current = { status, search: searchValue, range, from, to, sort, order, tax, ...updates }

      // Reset to page 1 on filter change
      if (current.status && current.status !== "all") params.set("status", current.status)
      if (current.search) params.set("search", current.search)
      // A preset stays relative to today, so store its key rather than its dates
      if (current.range) params.set("range", current.range)
      else {
        if (current.from) params.set("from", current.from)
        if (current.to) params.set("to", current.to)
      }
      if (current.sort && current.sort !== "created_at") params.set("sort", current.sort)
      if (current.order && current.order !== "desc") params.set("order", current.order)
      if (current.tax && current.tax !== "all") params.set("tax", current.tax)

      const qs = params.toString()
      startTransition(() => {
        router.push(`${pathname}${qs ? `?${qs}` : ""}`)
      })
    },
    [status, searchValue, range, from, to, sort, order, tax, pathname, router]
  )

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    updateFilters({ search: searchValue })
  }

  const clearFilters = () => {
    setSearchValue("")
    startTransition(() => {
      router.push(pathname)
    })
  }

  const handleDatePreset = (value: string) => {
    if (value === "all") updateFilters({ range: "", from: "", to: "" })
    else updateFilters({ range: value, from: "", to: "" })
  }

  // Editing a date turns the active preset into a custom range starting from its dates
  const handleDateChange = (key: "from" | "to", value: string) => {
    updateFilters({ range: "", [key]: value })
  }

  const hasFilters = status !== "all" || (tax ?? "all") !== "all" || search || from || to
  // Shown on the Filters button, so a phone user can tell filters are on without opening the drawer.
  const activeFilterCount = [status !== "all", (tax ?? "all") !== "all", Boolean(from || to)].filter(Boolean).length

  // The same controls render inline when the row is wide enough and inside the drawer when it
  // isn't. The drawer is portalled out of the size container, so the @2xl variants don't apply
  // there and the controls take the stacked, full-width base styles.
  const listControls = (
    <>
      {/* Status Filter */}
      <Select
        value={status}
        onValueChange={(value) => updateFilters({ status: value })}
      >
        <SelectTrigger className="w-full @2xl:w-[140px]" aria-label="Status">
          <SelectValue placeholder="Status" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All Status</SelectItem>
          <SelectItem value="draft">Draft</SelectItem>
          <SelectItem value="sent">Sent</SelectItem>
          <SelectItem value="paid">Paid</SelectItem>
          <SelectItem value="overdue">Overdue</SelectItem>
          <SelectItem value="cancelled">Cancelled</SelectItem>
        </SelectContent>
      </Select>

      {/* Tax Filter */}
      {tax !== undefined && (
        <Select
          value={tax}
          onValueChange={(value) => updateFilters({ tax: value })}
        >
          <SelectTrigger className="w-full @2xl:w-[140px]" aria-label="Tax">
            <SelectValue placeholder="Tax" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Invoices</SelectItem>
            <SelectItem value="taxed">With Tax</SelectItem>
            <SelectItem value="no-tax">No Tax</SelectItem>
          </SelectContent>
        </Select>
      )}

      {/* Sort */}
      <Select
        value={`${sort}-${order}`}
        onValueChange={(value) => {
          const [s, o] = value.split("-")
          updateFilters({ sort: s, order: o })
        }}
      >
        <SelectTrigger className="w-full @2xl:w-[160px]" aria-label="Sort by">
          <SelectValue placeholder="Sort by" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="created_at-desc">Newest First</SelectItem>
          <SelectItem value="created_at-asc">Oldest First</SelectItem>
          <SelectItem value="grand_total-desc">Amount: High-Low</SelectItem>
          <SelectItem value="grand_total-asc">Amount: Low-High</SelectItem>
          <SelectItem value="issue_date-desc">Date: Newest</SelectItem>
          <SelectItem value="issue_date-asc">Date: Oldest</SelectItem>
        </SelectContent>
      </Select>
    </>
  )

  const dateControls = (
    <>
      <Select value={dateValue} onValueChange={handleDatePreset}>
        <SelectTrigger className="w-full @2xl:w-[180px]" aria-label="Date range">
          <SelectValue placeholder="Date range" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All time</SelectItem>
          {DATE_PRESETS.map((key) => (
            <SelectItem key={key} value={key}>
              {presets[key].label}
            </SelectItem>
          ))}
          <SelectItem value="custom" disabled>
            Custom range
          </SelectItem>
        </SelectContent>
      </Select>
      <div className="grid grid-cols-2 gap-3 @2xl:flex @2xl:items-center">
        <label className="flex min-w-0 flex-col gap-1.5 @2xl:flex-row @2xl:items-center @2xl:gap-2">
          <span className="text-sm text-muted-foreground whitespace-nowrap">From:</span>
          <Input
            type="date"
            value={from}
            onChange={(e) => handleDateChange("from", e.target.value)}
            className="w-full @2xl:w-[160px]"
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 @2xl:flex-row @2xl:items-center @2xl:gap-2">
          <span className="text-sm text-muted-foreground whitespace-nowrap">To:</span>
          <Input
            type="date"
            value={to}
            onChange={(e) => handleDateChange("to", e.target.value)}
            className="w-full @2xl:w-[160px]"
          />
        </label>
      </div>
    </>
  )

  return (
    <div className="@container space-y-3">
      <div className="flex gap-2 @2xl:gap-3">
        {/* Search */}
        <form onSubmit={handleSearchSubmit} className="flex min-w-0 flex-1 gap-2">
          <Input
            placeholder="Search by number or client..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="@2xl:max-w-sm"
          />
          <Button type="submit" variant="secondary" size="sm" disabled={isPending} className="h-9">
            Search
          </Button>
        </form>

        {/* Narrow: the filters move into a drawer */}
        <Drawer>
          <DrawerTrigger asChild>
            <Button variant="outline" size="sm" className="h-9 shrink-0 @2xl:hidden">
              <SlidersHorizontalIcon aria-hidden />
              Filters
              {activeFilterCount > 0 && (
                <Badge className="h-5 min-w-5 px-1 tabular-nums" aria-label={`${activeFilterCount} active`}>
                  {activeFilterCount}
                </Badge>
              )}
            </Button>
          </DrawerTrigger>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>Filters</DrawerTitle>
              <DrawerDescription>Narrow the list by status and date, or change how it is sorted.</DrawerDescription>
            </DrawerHeader>
            <div className={cn("flex flex-col gap-3 overflow-y-auto px-4 transition-opacity", isPending && "opacity-60")}>
              {listControls}
              {dateControls}
            </div>
            <DrawerFooter className="pb-[max(1rem,env(safe-area-inset-bottom))]">
              <DrawerClose asChild>
                <Button>Show results</Button>
              </DrawerClose>
              {hasFilters && (
                <DrawerClose asChild>
                  <Button variant="ghost" onClick={clearFilters}>
                    Clear filters
                  </Button>
                </DrawerClose>
              )}
            </DrawerFooter>
          </DrawerContent>
        </Drawer>

        {/* Wide: the filters sit beside the search */}
        <div className="hidden gap-3 @2xl:flex">{listControls}</div>
      </div>

      {/* Date Range */}
      <div className="hidden flex-wrap items-center gap-3 @2xl:flex">
        {dateControls}
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            Clear Filters
          </Button>
        )}
      </div>
    </div>
  )
}
