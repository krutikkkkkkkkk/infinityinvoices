"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Alert02Icon,
  CheckmarkCircle02Icon,
  Copy01Icon,
  Download01Icon,
  FileImportIcon,
  Loading01Icon,
  Upload01Icon,
} from "@hugeicons/core-free-icons"
import { findExistingInvoiceNumbers, importInvoices } from "@/app/dashboard/invoices/import/actions"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { parseCsv, type CsvTable } from "@/lib/import/csv"
import {
  IMPORT_CHUNK_SIZE,
  IMPORT_FIELDS,
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_INVOICES,
  SAMPLE_CSV,
  buildImportPreview,
  detectDateOrder,
  detectMapping,
  importedStatus,
  mappingErrors,
  type ColumnMapping,
  type DateOrder,
  type ImportFieldKey,
  type ImportInvoice,
  type PreviewInvoice,
  type SkippedRow,
} from "@/lib/import/invoice-import"
import { getDocumentStatus } from "@/lib/document-status"
import { toISODate, startOfToday } from "@/lib/date-range"
import { formatDate, formatMoney } from "@/lib/format"
import { CURRENCIES, type Currency } from "@/lib/types"
import { cn } from "@/lib/utils"

type Step = "upload" | "map" | "review" | "done"
type Result = { imported: number; clientsCreated: number; skipped: { number: string; reason: string }[]; failed?: string }

const NOT_MAPPED = "__none__"
const PREVIEW_ROWS = 100
const MAX_ROWS = 50_000

/** For exports that don't fit: users can paste this into Claude together with their file. */
const CLAUDE_PROMPT = `Convert the attached invoice export into a CSV with exactly these columns:
Invoice Number,Invoice Date,Due Date,Customer Name,Customer Email,Currency,Total,Balance Due
Rules:
- One row per invoice. If the file has one row per line item, combine them per invoice number.
- Only include invoices that still have money owed (Balance Due > 0). Leave out paid, void, cancelled and draft invoices.
- Dates as YYYY-MM-DD. Amounts as plain numbers with 2 decimals, no currency symbols or thousands separators.
- Currency as a 3-letter code (INR, USD, EUR, GBP…).
- Total = grand total including tax. Balance Due = amount still unpaid.
- Leave a cell empty if the data isn't there; don't guess.
Return only the CSV.`

const STEPS: { key: Step; label: string }[] = [
  { key: "upload", label: "Upload" },
  { key: "map", label: "Match columns" },
  { key: "review", label: "Review" },
  { key: "done", label: "Done" },
]

function downloadSample() {
  const url = URL.createObjectURL(new Blob([SAMPLE_CSV], { type: "text/csv" }))
  const link = document.createElement("a")
  link.href = url
  link.download = "infinity-invoices-import-sample.csv"
  link.click()
  URL.revokeObjectURL(url)
}

/** Only the fields the server reads; the preview's extra fields stay in the browser. */
function toPayload({ number, issue_date, due_date, currency, client, line_items, total, amount_paid, notes }: PreviewInvoice): ImportInvoice {
  return { number, issue_date, due_date, currency, client, line_items, total, amount_paid, notes }
}

export function InvoiceImportWizard({ defaultCurrency }: { defaultCurrency: Currency }) {
  const router = useRouter()
  const [step, setStep] = useState<Step>("upload")
  const [fileName, setFileName] = useState("")
  const [table, setTable] = useState<CsvTable | null>(null)
  const [mapping, setMapping] = useState<ColumnMapping>({})
  const [dateOrder, setDateOrder] = useState<DateOrder>(defaultCurrency === "USD" ? "mdy" : "dmy")
  const [dateOrderDetected, setDateOrderDetected] = useState(false)
  const [currency, setCurrency] = useState<Currency>(defaultCurrency)
  const [createClients, setCreateClients] = useState(true)
  const [existing, setExisting] = useState<Set<string> | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    if (/\.(xlsx?|numbers|ods)$/i.test(file.name)) {
      toast.error("Save the spreadsheet as CSV first (File → Save As / Download → CSV), then upload that file.")
      return
    }
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      toast.error(`That file is over ${MAX_IMPORT_FILE_BYTES / 1024 / 1024} MB. Export only unpaid invoices, or split the file.`)
      return
    }
    const parsed = parseCsv(await file.text())
    if (parsed.rows.length === 0) {
      toast.error("No rows found. Check the file is a CSV with a header row.")
      return
    }
    if (parsed.rows.length > MAX_ROWS) {
      toast.error(`That file has more than ${MAX_ROWS.toLocaleString()} rows. Export only unpaid invoices, or split the file.`)
      return
    }
    const detected = detectMapping(parsed.headers)
    const dateColumns = [detected.issue_date, detected.due_date].filter((i): i is number => i !== undefined)
    const order = detectDateOrder(parsed.rows.flatMap((row) => dateColumns.map((i) => row[i] ?? "")))
    if (order) setDateOrder(order)
    setDateOrderDetected(Boolean(order))
    setFileName(file.name)
    setTable(parsed)
    setMapping(detected)
    setExisting(null)
    setStep("map")
  }

  const errors = useMemo(() => mappingErrors(mapping), [mapping])

  const preview = useMemo(
    () => (table ? buildImportPreview(table, mapping, { dateOrder, defaultCurrency: currency }) : null),
    [table, mapping, dateOrder, currency]
  )

  // Invoice numbers already in the account are skipped by the server; flag them in the preview too
  useEffect(() => {
    if (step !== "review" || !preview || existing) return
    let cancelled = false
    findExistingInvoiceNumbers(preview.invoices.slice(0, MAX_IMPORT_INVOICES).map((i) => i.number))
      .then((numbers) => !cancelled && setExisting(new Set(numbers)))
      .catch(() => !cancelled && setExisting(new Set()))
    return () => {
      cancelled = true
    }
  }, [step, preview, existing])

  const { ready, skipped } = useMemo(() => {
    if (!preview) return { ready: [] as PreviewInvoice[], skipped: [] as SkippedRow[] }
    const duplicates = preview.invoices.filter((i) => existing?.has(i.number))
    const ready = preview.invoices.filter((i) => !existing?.has(i.number))
    const skipped = [
      ...preview.skipped,
      ...duplicates.map((i) => ({ line: i.line, number: i.number, reason: "Already in Infinity Invoices" })),
    ].sort((a, b) => a.line - b.line)
    return { ready, skipped }
  }, [preview, existing])

  const today = toISODate(startOfToday())
  const outstanding = useMemo(() => {
    const byCurrency = new Map<Currency, number>()
    for (const invoice of ready) byCurrency.set(invoice.currency, (byCurrency.get(invoice.currency) ?? 0) + invoice.balance)
    return [...byCurrency.entries()]
  }, [ready])
  const overdueCount = ready.filter((i) => importedStatus(i.due_date, today) === "overdue").length
  const tooMany = ready.length > MAX_IMPORT_INVOICES

  const runImport = async () => {
    const chunks: PreviewInvoice[][] = []
    for (let i = 0; i < ready.length; i += IMPORT_CHUNK_SIZE) chunks.push(ready.slice(i, i + IMPORT_CHUNK_SIZE))

    const total: Result = { imported: 0, clientsCreated: 0, skipped: [] }
    setProgress({ done: 0, total: ready.length })
    for (const [index, chunk] of chunks.entries()) {
      let response: Awaited<ReturnType<typeof importInvoices>>
      try {
        response = await importInvoices({ invoices: chunk.map(toPayload), createClients })
      } catch {
        response = { error: "Something went wrong while importing." }
      }
      if ("error" in response) {
        if (response.error.startsWith("PRO_REQUIRED:")) {
          setProgress(null)
          toast.error(response.error.replace("PRO_REQUIRED:", ""), {
            action: { label: "Upgrade", onClick: () => router.push("/dashboard/plan") },
          })
          return
        }
        total.failed = response.error
        break
      }
      total.imported += response.imported
      total.clientsCreated += response.clientsCreated
      total.skipped.push(...response.skipped)
      setProgress({ done: Math.min(ready.length, (index + 1) * IMPORT_CHUNK_SIZE), total: ready.length })
    }
    setProgress(null)
    setResult(total)
    setStep("done")
    router.refresh()
  }

  const reset = () => {
    setStep("upload")
    setTable(null)
    setMapping({})
    setExisting(null)
    setResult(null)
    setFileName("")
    if (inputRef.current) inputRef.current.value = ""
  }

  const stepIndex = STEPS.findIndex((s) => s.key === step)

  return (
    <div className="flex flex-col gap-6">
      <ol className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
        {STEPS.map((s, i) => (
          <li key={s.key} className="flex items-center gap-2">
            <span
              className={cn(
                "flex size-6 items-center justify-center rounded-full border text-xs font-medium",
                i < stepIndex && "border-primary bg-primary text-primary-foreground",
                i === stepIndex && "border-primary text-primary",
                i > stepIndex && "text-muted-foreground"
              )}
            >
              {i + 1}
            </span>
            <span className={cn(i === stepIndex ? "font-medium" : "text-muted-foreground")}>{s.label}</span>
            {i < STEPS.length - 1 && <span className="mx-1 h-px w-6 bg-border" aria-hidden />}
          </li>
        ))}
      </ol>

      {step === "upload" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_380px]">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Upload your export</CardTitle>
              <CardDescription>
                Export your invoices from the other app as a CSV file. Only invoices with money still owed are imported.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragging(true)
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragging(false)
                  handleFile(e.dataTransfer.files[0])
                }}
                className={cn(
                  "flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed px-6 py-12 text-center transition-colors",
                  dragging ? "border-primary bg-primary/5" : "hover:border-primary/50 hover:bg-muted/40"
                )}
              >
                <HugeiconsIcon icon={Upload01Icon} size={32} className="text-muted-foreground" />
                <span className="font-medium">Drop a CSV file here, or click to choose</span>
                <span className="text-xs text-muted-foreground">
                  .csv up to {MAX_IMPORT_FILE_BYTES / 1024 / 1024} MB · Excel files: save as CSV first
                </span>
              </button>
              <input
                ref={inputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span>Not sure about the layout?</span>
                <Button variant="outline" size="sm" onClick={downloadSample}>
                  <HugeiconsIcon icon={Download01Icon} size={14} className="mr-1.5" />
                  Download sample CSV
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="flex flex-col gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">What gets imported</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-muted-foreground">
                <p>
                  <span className="font-medium text-foreground">Needed:</span> invoice number, invoice date, client name, and
                  the total or balance due.
                </p>
                <p>
                  <span className="font-medium text-foreground">Optional:</span> due date, client email, phone, address and
                  GSTIN, currency, status, notes, and line items (one row per item).
                </p>
                <p>
                  Invoices come in as <span className="font-medium text-foreground">Sent</span>, or{" "}
                  <span className="font-medium text-foreground">Overdue</span> once past due. What the client already paid
                  is recorded as a payment, so the balance due matches your old app.
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Export doesn't fit?</CardTitle>
                <CardDescription>
                  Attach your export to a chat with Claude along with this prompt, then upload the CSV it returns.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-3 text-xs">{CLAUDE_PROMPT}</pre>
                <Button
                  variant="outline"
                  size="sm"
                  className="self-start"
                  onClick={() =>
                    navigator.clipboard
                      .writeText(CLAUDE_PROMPT)
                      .then(() => toast.success("Prompt copied"))
                      .catch(() => toast.error("Couldn't copy. Select the text and copy it instead."))
                  }
                >
                  <HugeiconsIcon icon={Copy01Icon} size={14} className="mr-1.5" />
                  Copy prompt
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {step === "map" && table && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Match columns</CardTitle>
            <CardDescription>
              {fileName} · {table.rows.length.toLocaleString()} row{table.rows.length === 1 ? "" : "s"}. We matched what we
              could; check each field and pick the right column.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            {(["Invoice", "Client", "Amounts", "Line items"] as const).map((group) => (
              <div key={group} className="flex flex-col gap-3">
                <h3 className="text-sm font-semibold">{group}</h3>
                <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
                  {IMPORT_FIELDS.filter((f) => f.group === group).map((field) => (
                    <MappingRow
                      key={field.key}
                      fieldKey={field.key}
                      label={field.label}
                      required={field.required}
                      hint={field.hint}
                      table={table}
                      value={mapping[field.key]}
                      onChange={(index) =>
                        setMapping((prev) => {
                          const next = { ...prev }
                          if (index === undefined) delete next[field.key]
                          else next[field.key] = index
                          return next
                        })
                      }
                    />
                  ))}
                </div>
              </div>
            ))}

            <div className="grid grid-cols-1 gap-4 border-t pt-6 md:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label>Date format</Label>
                <Select value={dateOrder} onValueChange={(v) => setDateOrder(v as DateOrder)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="dmy">Day first: 31/12/2026</SelectItem>
                    <SelectItem value="mdy">Month first: 12/31/2026</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {dateOrderDetected
                    ? "Detected from your file."
                    : "Only matters for dates like 03/04/2026. Dates such as 2026-04-03 or 3 Apr 2026 are always read correctly."}
                </p>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Currency</Label>
                <Select value={currency} onValueChange={(v) => setCurrency(v as Currency)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.value} · {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {mapping.currency !== undefined
                    ? "Used for rows with an empty currency cell."
                    : "Your file has no currency column, so every invoice uses this one."}
                </p>
              </div>
            </div>

            {errors.length > 0 && (
              <Alert variant="destructive">
                <HugeiconsIcon icon={Alert02Icon} size={16} />
                <AlertTitle>A few columns are still needed</AlertTitle>
                <AlertDescription>
                  <ul className="list-disc pl-4">
                    {errors.map((e) => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            <div className="flex justify-between gap-2">
              <Button variant="outline" onClick={reset}>
                Choose another file
              </Button>
              <Button
                disabled={errors.length > 0}
                onClick={() => {
                  setExisting(null)
                  setStep("review")
                }}
              >
                Review invoices
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === "review" && preview && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Stat label="Ready to import" value={existing ? ready.length.toLocaleString() : "…"} />
            <Stat label="Overdue" value={existing ? overdueCount.toLocaleString() : "…"} />
            <Stat
              label="Outstanding"
              value={existing ? (outstanding.length ? outstanding.map(([c, amount]) => formatMoney(amount, c)).join(" · ") : "—") : "…"}
            />
          </div>

          {tooMany && (
            <Alert variant="destructive">
              <HugeiconsIcon icon={Alert02Icon} size={16} />
              <AlertTitle>Too many invoices in one file</AlertTitle>
              <AlertDescription>
                You can import up to {MAX_IMPORT_INVOICES.toLocaleString()} invoices at a time. Split the file and import each
                part; invoices already imported are skipped automatically.
              </AlertDescription>
            </Alert>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Invoices to import</CardTitle>
              <CardDescription>
                {ready.length > PREVIEW_ROWS ? `Showing the first ${PREVIEW_ROWS} of ${ready.length.toLocaleString()}.` : "Check the amounts and dates look right."}
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              {!existing ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
                  <HugeiconsIcon icon={Loading01Icon} size={16} className="animate-spin" />
                  Checking for invoices you already have…
                </div>
              ) : ready.length === 0 ? (
                <p className="py-12 text-center text-sm text-muted-foreground">
                  Nothing to import. Every row was skipped; see the reasons below.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Number</TableHead>
                      <TableHead>Client</TableHead>
                      <TableHead>Issue date</TableHead>
                      <TableHead className="hidden md:table-cell">Due date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="hidden text-right sm:table-cell">Total</TableHead>
                      <TableHead className="text-right">Balance due</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ready.slice(0, PREVIEW_ROWS).map((invoice) => {
                      const status = getDocumentStatus(importedStatus(invoice.due_date, today))
                      return (
                        <TableRow key={invoice.number}>
                          <TableCell className="font-medium">{invoice.number}</TableCell>
                          <TableCell className="max-w-[200px] truncate">{invoice.client.name}</TableCell>
                          <TableCell className="whitespace-nowrap">{formatDate(invoice.issue_date)}</TableCell>
                          <TableCell className="hidden whitespace-nowrap md:table-cell">{formatDate(invoice.due_date)}</TableCell>
                          <TableCell>
                            <Badge variant="secondary" className={cn("gap-1", status.className)}>
                              <HugeiconsIcon icon={status.icon} size={12} className={status.iconClassName} />
                              {status.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="hidden whitespace-nowrap text-right sm:table-cell">
                            {formatMoney(invoice.grandTotal, invoice.currency)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right font-medium">
                            {formatMoney(invoice.balance, invoice.currency)}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {existing && skipped.length > 0 && <SkippedList rows={skipped} title={`${skipped.length.toLocaleString()} skipped`} />}

          <Card>
            <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex items-start gap-3 text-sm">
                <Checkbox checked={createClients} onCheckedChange={(v) => setCreateClients(v === true)} className="mt-0.5" />
                <span>
                  <span className="font-medium">Add new clients to my client list</span>
                  <span className="block text-muted-foreground">
                    Clients you already have are matched by email or name either way.
                  </span>
                </span>
              </label>
              <div className="flex gap-2">
                <Button variant="outline" disabled={Boolean(progress)} onClick={() => setStep("map")}>
                  Back
                </Button>
                <Button disabled={!existing || ready.length === 0 || tooMany || Boolean(progress)} onClick={runImport}>
                  {progress ? (
                    <HugeiconsIcon icon={Loading01Icon} size={16} className="mr-2 animate-spin" />
                  ) : (
                    <HugeiconsIcon icon={FileImportIcon} size={16} className="mr-2" />
                  )}
                  Import {ready.length.toLocaleString()} invoice{ready.length === 1 ? "" : "s"}
                </Button>
              </div>
            </CardContent>
            {progress && (
              <CardContent className="flex flex-col gap-2 pt-0">
                <Progress value={(progress.done / progress.total) * 100} />
                <p className="text-xs text-muted-foreground">
                  Imported {progress.done.toLocaleString()} of {progress.total.toLocaleString()}… keep this page open.
                </p>
              </CardContent>
            )}
          </Card>
        </div>
      )}

      {step === "done" && result && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <HugeiconsIcon
              icon={result.failed ? Alert02Icon : CheckmarkCircle02Icon}
              size={40}
              className={result.failed ? "text-destructive" : "text-success"}
            />
            <p className="text-lg font-semibold">
              {result.imported.toLocaleString()} invoice{result.imported === 1 ? "" : "s"} imported
            </p>
            <p className="max-w-md text-sm text-muted-foreground">
              {result.clientsCreated > 0 &&
                `${result.clientsCreated.toLocaleString()} new client${result.clientsCreated === 1 ? "" : "s"} added. `}
              {result.failed
                ? `${result.failed} The rest weren't imported. Upload the same file again to finish; invoices already imported are skipped.`
                : "They're in your invoice list with their balances, ready for reminders and payments."}
            </p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={reset}>
                Import another file
              </Button>
              <Button asChild>
                <Link href="/dashboard/invoices">View invoices</Link>
              </Button>
            </div>
          </CardContent>
          {result.skipped.length > 0 && (
            <CardContent>
              <SkippedList
                rows={result.skipped.map((s) => ({ line: 0, ...s }))}
                title={`${result.skipped.length.toLocaleString()} skipped during import`}
                hideLine
              />
            </CardContent>
          )}
        </Card>
      )}
    </div>
  )
}

function MappingRow({
  fieldKey,
  label,
  required,
  hint,
  table,
  value,
  onChange,
}: {
  fieldKey: ImportFieldKey
  label: string
  required?: boolean
  hint?: string
  table: CsvTable
  value: number | undefined
  onChange: (index: number | undefined) => void
}) {
  const sample = value === undefined ? "" : table.rows.find((row) => row[value])?.[value] ?? ""
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`map-${fieldKey}`}>
        {label}
        {required && <span className="text-destructive"> *</span>}
      </Label>
      <Select
        value={value === undefined ? NOT_MAPPED : String(value)}
        onValueChange={(v) => onChange(v === NOT_MAPPED ? undefined : Number(v))}
      >
        <SelectTrigger id={`map-${fieldKey}`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NOT_MAPPED}>
            <span className="text-muted-foreground">Not in my file</span>
          </SelectItem>
          {table.headers.map((header, index) => (
            <SelectItem key={index} value={String(index)}>
              {header}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="truncate text-xs text-muted-foreground">
        {sample ? <>e.g. “{sample}”</> : hint ?? " "}
      </p>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="mt-1 truncate text-xl font-semibold">{value}</p>
      </CardContent>
    </Card>
  )
}

function SkippedList({ rows, title, hideLine }: { rows: SkippedRow[]; title: string; hideLine?: boolean }) {
  const [open, setOpen] = useState(false)
  // Group by reason so a file with hundreds of paid invoices reads as one line
  const reasons = useMemo(() => {
    const counts = new Map<string, number>()
    for (const row of rows) {
      const reason = row.reason.replace(/“.*”/, "…")
      counts.set(reason, (counts.get(reason) ?? 0) + 1)
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [rows])

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{reasons.map(([reason, count]) => `${reason} (${count})`).join(" · ")}</CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => setOpen((o) => !o)}>
          {open ? "Hide details" : "Show details"}
        </Button>
        {open && (
          <div className="mt-2 max-h-80 overflow-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  {!hideLine && <TableHead className="w-20">Row</TableHead>}
                  <TableHead>Invoice</TableHead>
                  <TableHead>Reason</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row, i) => (
                  <TableRow key={`${row.line}-${row.number}-${i}`}>
                    {!hideLine && <TableCell className="text-muted-foreground">{row.line}</TableCell>}
                    <TableCell className="font-medium">{row.number || "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{row.reason}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
