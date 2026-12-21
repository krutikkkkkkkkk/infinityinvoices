import { CURRENCIES, type Document, type LineItem, type LogoBackground, type LogoSize, type PaymentMethodType } from "./types"
import { escapeHtml, safeHttpUrl } from "./escape-html"
import { taxIdLabel } from "./tax-id"

/**
 * Print-ready HTML generator for invoices and quotations.
 *
 * Every template shares the same page shell:
 *  - A4 with zero @page margins so full-bleed designs work.
 *  - A table-based shell whose <thead>/<tfoot> spacer rows repeat on every
 *    printed page, giving consistent top/bottom breathing room on multi-page
 *    documents without clipping backgrounds.
 *  - `position: fixed` decorations (sidebars, frames) repeat on each page.
 *  - Line-item rows never split across pages and the table header repeats.
 *
 * All user-supplied strings are HTML-escaped before they reach the markup.
 */

/** The GST templates that split the tax: within a state, between states, or within a union territory. */
export type GstSplit = "cgst_sgst" | "igst" | "cgst_utgst"

export type TemplateType =
  | "classic"
  | "minimal"
  | "tax"
  | "dark"
  | "executive"
  | "bold"
  | "studio"
  | "ledger"
  | "aurora"
  | "monogram"
  | GstSplit

export const TEMPLATE_TYPES: readonly TemplateType[] = [
  "classic",
  "minimal",
  "tax",
  "cgst_sgst",
  "igst",
  "cgst_utgst",
  "dark",
  "executive",
  "bold",
  "studio",
  "ledger",
  "aurora",
  "monogram",
] as const

/** The name each template goes by in the app. */
export const TEMPLATE_LABELS: Record<TemplateType, string> = {
  classic: "Classic",
  minimal: "Minimal",
  tax: "GST, one amount",
  cgst_sgst: "CGST + SGST",
  igst: "IGST",
  cgst_utgst: "CGST + UTGST",
  dark: "Dark Modern",
  executive: "Executive",
  bold: "Bold",
  studio: "Studio",
  ledger: "Ledger",
  aurora: "Aurora",
  monogram: "Monogram",
}

export function isTemplateType(value: unknown): value is TemplateType {
  return typeof value === "string" && (TEMPLATE_TYPES as readonly string[]).includes(value)
}

// ---------------------------------------------------------------------------
// Colours
// ---------------------------------------------------------------------------

/** The two colours a template is built from. Both are 6-digit lowercase hex. */
export interface TemplateColors {
  /** Dominant colour: headers, bands, sidebars, table heads, totals. */
  primary: string
  /** Highlight colour: rules, due dates, balance due, markers. */
  accent: string
}

export const TEMPLATE_DEFAULT_COLORS: Record<TemplateType, TemplateColors> = {
  classic: { primary: "#1a1a1a", accent: "#635bff" },
  minimal: { primary: "#1a1a1a", accent: "#8a8a80" },
  tax: { primary: "#1f2937", accent: "#b91c1c" },
  cgst_sgst: { primary: "#1f2937", accent: "#1d4ed8" },
  igst: { primary: "#1f2937", accent: "#0f766e" },
  cgst_utgst: { primary: "#1f2937", accent: "#7c3aed" },
  dark: { primary: "#1c1c1e", accent: "#fbbf24" },
  executive: { primary: "#1e3a5f", accent: "#d4af37" },
  bold: { primary: "#0d0d0d", accent: "#fbbf24" },
  studio: { primary: "#1c1917", accent: "#c2410c" },
  ledger: { primary: "#111111", accent: "#16a34a" },
  aurora: { primary: "#4f46e5", accent: "#db2777" },
  monogram: { primary: "#14532d", accent: "#a47e3b" },
}

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

/**
 * Returns the colour as 6-digit lowercase hex, or null when it isn't a plain hex
 * colour. Colours are interpolated into CSS, so nothing else may get through.
 */
export function normalizeHexColor(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!HEX_COLOR.test(trimmed)) return null
  const hex = trimmed.slice(1).toLowerCase()
  return `#${hex.length === 3 ? hex.split("").map((ch) => ch + ch).join("") : hex}`
}

/** The template's defaults with any valid overrides applied. */
export function resolveTemplateColors(
  template: TemplateType,
  overrides?: Partial<TemplateColors> | null
): TemplateColors {
  const defaults = TEMPLATE_DEFAULT_COLORS[template]
  return {
    primary: normalizeHexColor(overrides?.primary) ?? defaults.primary,
    accent: normalizeHexColor(overrides?.accent) ?? defaults.accent,
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function rgbToHex(rgb: [number, number, number]): string {
  return `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`
}

/** Mixes `from` towards `to` by `amount` (0 = from, 1 = to). Inputs must be normalised hex. */
export function mixColors(from: string, to: string, amount: number): string {
  const a = hexToRgb(from)
  const b = hexToRgb(to)
  return rgbToHex([a[0] + (b[0] - a[0]) * amount, a[1] + (b[1] - a[1]) * amount, a[2] + (b[2] - a[2]) * amount])
}

const tint = (hex: string, amount: number) => mixColors(hex, "#ffffff", amount)
const shade = (hex: string, amount: number) => mixColors(hex, "#000000", amount)

/** The colour as text on white: itself when dark enough to read, otherwise darkened. */
function ink(hex: string): string {
  return contrastText(hex) === "#ffffff" ? hex : shade(hex, 0.5)
}

/** The accent as text on a primary-coloured surface: darkened when that surface is light. */
function accentOn(surface: string, accent: string): string {
  return contrastText(surface) === "#ffffff" ? accent : ink(accent)
}

/** White or near-black, whichever reads better on the given background. */
export function contrastText(background: string): "#ffffff" | "#111827" {
  const [r, g, b] = hexToRgb(background).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return luminance > 0.4 ? "#111827" : "#ffffff"
}

export const LOGO_SIZES: { value: LogoSize; label: string }[] = [
  { value: "small", label: "S" },
  { value: "medium", label: "M" },
  { value: "large", label: "L" },
  { value: "xlarge", label: "XL" },
]

/** Multiplier on each template's own logo box; medium is the original design. */
const LOGO_SCALE: Record<LogoSize, number> = { small: 0.75, medium: 1, large: 1.4, xlarge: 1.8 }

export function isLogoSize(value: unknown): value is LogoSize {
  return typeof value === "string" && value in LOGO_SCALE
}

export const LOGO_BACKGROUNDS: { value: LogoBackground; label: string }[] = [
  { value: "original", label: "Original" },
  { value: "white", label: "White" },
  { value: "black", label: "Black" },
  { value: "invert", label: "Invert" },
]

/**
 * Inline style for a bare logo image. White and black put the logo on a padded tile; content-box
 * keeps the padding outside each template's logo box so the logo itself isn't shrunk. Invert
 * flips light and dark, and the hue rotation turns the colours back so the brand hue survives.
 */
const LOGO_BACKGROUND_STYLE: Record<LogoBackground, string> = {
  original: "",
  white: "background: #ffffff; padding: 6px; border-radius: 6px; box-sizing: content-box;",
  black: "background: #000000; padding: 6px; border-radius: 6px; box-sizing: content-box;",
  invert: "filter: invert(1) hue-rotate(180deg);",
}

export function isLogoBackground(value: unknown): value is LogoBackground {
  return typeof value === "string" && value in LOGO_BACKGROUND_STYLE
}

/**
 * Background for templates that already hold the logo in their own white box (Dark, Executive):
 * the box takes the chosen colour instead of nesting a second tile, and turns transparent for
 * Invert so the light logo sits on the template's dark surface.
 */
function logoBoxColor(background: LogoBackground): string {
  return background === "black" ? "#000000" : background === "invert" ? "transparent" : "#ffffff"
}

/** ` style="..."` for the logo image, or "". In a boxed template only Invert touches the image. */
function logoStyle(ctx: { logoBackground: LogoBackground }, opts: { boxed?: boolean } = {}): string {
  const background = opts.boxed && ctx.logoBackground !== "invert" ? "original" : ctx.logoBackground
  const style = LOGO_BACKGROUND_STYLE[background]
  return style ? ` style="${style}"` : ""
}

export interface TemplateProfile {
  company_name?: string | null
  company_address?: string | null
  gst_id?: string | null
  email?: string | null
  phone?: string | null
  logo_url?: string | null
  logo_size?: string | null
  logo_background?: string | null
  upi_id?: string | null
  paypal_email?: string | null
  bank_name?: string | null
  bank_account_name?: string | null
  bank_account_number?: string | null
  bank_routing_number?: string | null
  bank_swift_code?: string | null
}

export type DocumentWithItems = Document & { line_items?: LineItem[] | null }

const INTER_FAMILY = "family=Inter:wght@400;500;600;700;800;900"
const FONT_URL = `https://fonts.googleapis.com/css2?${INTER_FAMILY}&display=swap`
/** Inter plus Fraunces, for the serif templates (Studio, Monogram). */
const SERIF_FONT_URL = `https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,500;0,9..144,600;1,9..144,400&${INTER_FAMILY}&display=swap`
/** Inter plus IBM Plex Mono, for Ledger. */
const MONO_FONT_URL = `https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&${INTER_FAMILY}&display=swap`
const SERIF = `"Fraunces", "Iowan Old Style", Georgia, "Times New Roman", serif`
const MONO = `"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const esc = escapeHtml

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

export function formatMoney(amount: number, currency: string): string {
  const symbol = CURRENCIES.find((c) => c.value === currency)?.symbol ?? ""
  const abs = Math.abs(amount).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return `${amount < 0 ? "-" : ""}${symbol}${abs}`
}

function formatQty(value: number): string {
  return value.toLocaleString("en-IN", { maximumFractionDigits: 3 })
}

type DateStyle = "long" | "short" | "numeric"

export function formatDate(value: string | null | undefined, style: DateStyle = "long"): string {
  if (!value) return ""
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(value)
  if (Number.isNaN(date.getTime())) return esc(value)
  if (style === "numeric") {
    return date.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" })
  }
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: style === "long" ? "long" : "short",
    year: "numeric",
  })
}

function qrImageUrl(data: string, size: number): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=0&data=${encodeURIComponent(data)}`
}

// ---------------------------------------------------------------------------
// Render context
// ---------------------------------------------------------------------------

interface Party {
  name: string
  address: string
  email: string
  phone: string
  gst: string
  /** What the tax ID is called where the party is: GSTIN, VAT number, ABN, or Tax ID. */
  gstLabel: string
}

interface Totals {
  subtotal: number
  tax: number
  discountAmount: number
  discountLabel: string
  total: number
  amountPaid: number
  credited: number
  balanceDue: number
}

interface PaymentInfo {
  show: boolean
  bank: {
    name: string
    accountName: string
    accountNumber: string
    routing: string
    swift: string
  } | null
  upi: { id: string; qr: string } | null
  paypal: string | null
  other: string | null
}

interface Ctx {
  doc: DocumentWithItems
  items: LineItem[]
  isQuote: boolean
  label: string
  number: string
  currency: string
  includeTax: boolean
  money: (amount: number) => string
  issueDate: (style?: DateStyle) => string
  secondaryDate: { label: string; value: string | null }
  status: string
  statusBadge: string
  company: Party
  logo: string
  /** Scales a template's logo dimension (px) by the profile's logo size. */
  logoPx: (px: number) => string
  /** What sits behind the logo: see logoStyle and logoBoxColor. */
  logoBackground: LogoBackground
  client: Party
  totals: Totals
  payment: PaymentInfo
  notes: string
  terms: string
  termsLabel: string
  colors: TemplateColors
}

function buildContext(
  doc: DocumentWithItems,
  profile: TemplateProfile | null | undefined,
  colors: TemplateColors
): Ctx {
  const p = profile ?? {}
  const items = [...(doc.line_items ?? [])].sort(
    (a, b) => (num(a.sort_order) ?? 0) - (num(b.sort_order) ?? 0)
  )
  const isQuote = doc.type === "quotation"
  const includeTax = doc.include_tax !== false
  const currency = doc.currency || "INR"
  const money = (amount: number) => formatMoney(amount, currency)

  const computedSubtotal = items.reduce(
    (sum, item) => sum + (num(item.quantity) ?? 0) * (num(item.rate) ?? 0),
    0
  )
  const computedTax = includeTax
    ? items.reduce(
        (sum, item) =>
          sum +
          ((num(item.quantity) ?? 0) * (num(item.rate) ?? 0) * (num(item.tax_percent) ?? 0)) / 100,
        0
      )
    : 0

  const subtotal = num(doc.subtotal) ?? computedSubtotal
  const tax = includeTax ? (num(doc.tax_total) ?? computedTax) : 0
  const discountValue = num(doc.discount_value) ?? 0
  const discountAmount =
    discountValue > 0
      ? doc.discount_type === "percentage"
        ? (subtotal * discountValue) / 100
        : discountValue
      : 0
  const discountLabel =
    doc.discount_type === "percentage" && discountValue > 0
      ? `Discount (${formatQty(discountValue)}%)`
      : "Discount"
  const total = num(doc.grand_total) ?? subtotal + tax - discountAmount
  const amountPaid = !isQuote ? Math.max(num(doc.amount_paid) ?? 0, 0) : 0
  const credited = !isQuote ? Math.max(num(doc.credit_total) ?? 0, 0) : 0
  const balanceDue = Math.max(total - amountPaid - credited, 0)

  // Only the payment methods ticked on the document go on the page. Documents saved
  // before the selector existed have no list and fall back to whatever the profile holds.
  const selected = Array.isArray(doc.payment_methods) ? new Set<string>(doc.payment_methods) : null
  const enabled = (method: PaymentMethodType) => (selected ? selected.has(method) : true)
  const pick = (docValue: unknown, profileValue: unknown) =>
    String(docValue ?? "").trim() || String(profileValue ?? "").trim()

  const upiId = enabled("upi") ? pick(doc.upi_id, p.upi_id) : ""
  const paypalEmail = enabled("paypal") ? pick(doc.paypal_email, p.paypal_email) : ""
  const otherInstructions = enabled("other") ? String(doc.payment_method ?? "").trim() : ""
  const bank = enabled("bank")
    ? {
        name: pick(doc.bank_name, p.bank_name),
        accountName: pick(doc.bank_account_name, p.bank_account_name),
        accountNumber: pick(doc.bank_account_number, p.bank_account_number),
        routing: pick(doc.bank_routing_number, p.bank_routing_number),
        swift: pick(doc.bank_swift_code, p.bank_swift_code),
      }
    : null
  const companyName = (p.company_name || "").trim()
  const upiParams = new URLSearchParams({ pa: upiId, pn: companyName || "Payee" })
  if (currency === "INR" && balanceDue > 0) {
    upiParams.set("am", balanceDue.toFixed(2))
    upiParams.set("cu", "INR")
  }
  const upiUri = `upi://pay?${upiParams.toString()}`

  const hasBank = Boolean(bank && (bank.name || bank.accountNumber))
  const payment: PaymentInfo = {
    show: !isQuote && Boolean(hasBank || upiId || paypalEmail || otherInstructions),
    bank:
      hasBank && bank
        ? {
            name: esc(bank.name),
            accountName: esc(bank.accountName),
            accountNumber: esc(bank.accountNumber),
            routing: esc(bank.routing),
            swift: esc(bank.swift),
          }
        : null,
    upi: upiId ? { id: esc(upiId), qr: qrImageUrl(upiUri, 240) } : null,
    paypal: paypalEmail ? esc(paypalEmail) : null,
    other: otherInstructions ? esc(otherInstructions) : null,
  }

  const status = String(doc.status || "")
  const badgeStatuses: Record<string, string> = {
    paid: "Paid",
    overdue: "Overdue",
    cancelled: "Cancelled",
  }
  const statusBadge =
    !isQuote && badgeStatuses[status]
      ? `<span class="status-badge status-${esc(status)}">${badgeStatuses[status]}</span>`
      : ""

  const logoUrl = safeHttpUrl(p.logo_url)

  return {
    doc,
    items,
    isQuote,
    label: isQuote ? "Quotation" : "Invoice",
    number: esc(doc.number || "DRAFT"),
    currency,
    includeTax,
    money,
    issueDate: (style: DateStyle = "long") => formatDate(doc.issue_date, style),
    secondaryDate: isQuote
      ? { label: "Valid Until", value: doc.valid_until || doc.due_date || null }
      : { label: "Due Date", value: doc.due_date || null },
    status,
    statusBadge,
    company: {
      name: esc(companyName || "Your Company"),
      address: esc(p.company_address),
      email: esc(p.email),
      phone: esc(p.phone),
      gst: esc(p.gst_id),
      gstLabel: taxIdLabel(p.gst_id, currency),
    },
    logo: logoUrl ? esc(logoUrl) : "",
    logoPx: (px) => `${Math.round(px * LOGO_SCALE[isLogoSize(p.logo_size) ? p.logo_size : "medium"])}px`,
    logoBackground: isLogoBackground(p.logo_background) ? p.logo_background : "original",
    client: {
      name: esc(doc.client_name || "Client"),
      address: esc(doc.client_address),
      email: esc(doc.client_email),
      phone: "",
      gst: esc(doc.client_gst_id),
      gstLabel: taxIdLabel(doc.client_gst_id, currency),
    },
    totals: { subtotal, tax, discountAmount, discountLabel, total, amountPaid, credited, balanceDue },
    payment,
    notes: esc(doc.notes),
    terms: esc(doc.terms),
    termsLabel: isQuote ? "Quote Terms & Validity" : "Terms & Conditions",
    colors,
  }
}

// ---------------------------------------------------------------------------
// Shared partials
// ---------------------------------------------------------------------------

function partyLines(party: Party, opts: { gstLabel?: string } = {}): string {
  const gstLabel = opts.gstLabel ?? party.gstLabel
  return [
    party.address ? `<div class="party-line pre">${party.address}</div>` : "",
    party.email ? `<div class="party-line">${party.email}</div>` : "",
    party.phone ? `<div class="party-line">${party.phone}</div>` : "",
    party.gst ? `<div class="party-line party-gst">${gstLabel}: ${party.gst}</div>` : "",
  ].join("")
}

interface ItemsOptions {
  index?: boolean
  /** Narrower numeric columns for layouts with a reduced content width (e.g. sidebars). */
  compact?: boolean
  labels?: Partial<Record<"index" | "item" | "qty" | "rate" | "tax" | "amount", string>>
}

function itemsTable(ctx: Ctx, opts: ItemsOptions = {}): string {
  const labels = {
    index: "#",
    item: "Item",
    qty: "Qty",
    rate: "Rate",
    tax: "Tax",
    amount: "Amount",
    ...opts.labels,
  }
  const showIndex = opts.index === true

  const rows = ctx.items
    .map((item, i) => {
      const qty = num(item.quantity) ?? 0
      const rate = num(item.rate) ?? 0
      const taxPct = num(item.tax_percent) ?? 0
      const amount =
        num(item.line_total) ?? qty * rate * (ctx.includeTax ? 1 + taxPct / 100 : 1)
      const name = esc(item.name || item.description || "")
      const description = item.name && item.description ? esc(item.description) : ""
      return `<tr>
        ${showIndex ? `<td class="c-index">${i + 1}</td>` : ""}
        <td class="c-item"><div class="item-name">${name}</div>${
          description ? `<div class="item-desc pre">${description}</div>` : ""
        }</td>
        <td class="num">${formatQty(qty)}</td>
        <td class="num">${ctx.money(rate)}</td>
        ${ctx.includeTax ? `<td class="num">${formatQty(taxPct)}%</td>` : ""}
        <td class="num c-amount">${ctx.money(amount)}</td>
      </tr>`
    })
    .join("")

  const emptyRow = `<tr><td class="c-empty" colspan="${
    (showIndex ? 1 : 0) + 4 + (ctx.includeTax ? 1 : 0)
  }">No line items</td></tr>`

  const widths = opts.compact
    ? { index: "8mm", qty: "13mm", rate: "26mm", tax: "13mm", amount: "29mm" }
    : { index: "9mm", qty: "17mm", rate: "31mm", tax: "15mm", amount: "34mm" }

  return `<table class="items">
    <colgroup>
      ${showIndex ? `<col style="width:${widths.index}">` : ""}
      <col>
      <col style="width:${widths.qty}">
      <col style="width:${widths.rate}">
      ${ctx.includeTax ? `<col style="width:${widths.tax}">` : ""}
      <col style="width:${widths.amount}">
    </colgroup>
    <thead><tr>
      ${showIndex ? `<th class="c-index">${labels.index}</th>` : ""}
      <th class="c-item">${labels.item}</th>
      <th class="num">${labels.qty}</th>
      <th class="num">${labels.rate}</th>
      ${ctx.includeTax ? `<th class="num">${labels.tax}</th>` : ""}
      <th class="num">${labels.amount}</th>
    </tr></thead>
    <tbody>${rows || emptyRow}</tbody>
  </table>`
}

interface TotalsOptions {
  taxLabel?: string
  subtotalLabel?: string
  /** Shown in place of the single tax line, e.g. CGST and SGST. The amounts must add up to the tax total. */
  taxRows?: { label: string; amount: number }[]
}

function totalsRows(ctx: Ctx, opts: TotalsOptions = {}): string {
  const t = ctx.totals
  const rows: string[] = []
  rows.push(
    `<div class="tr"><span>${opts.subtotalLabel ?? "Subtotal"}</span><span class="num">${ctx.money(t.subtotal)}</span></div>`
  )
  if (ctx.includeTax && t.tax > 0) {
    const taxRows = opts.taxRows ?? [{ label: opts.taxLabel ?? "Tax", amount: t.tax }]
    for (const row of taxRows) {
      rows.push(
        `<div class="tr tr-tax"><span>${row.label}</span><span class="num">${ctx.money(row.amount)}</span></div>`
      )
    }
  }
  if (t.discountAmount > 0) {
    rows.push(
      `<div class="tr tr-discount"><span>${t.discountLabel}</span><span class="num">-${ctx.money(t.discountAmount)}</span></div>`
    )
  }
  rows.push(`<div class="tr tr-total"><span>Total</span><span class="num">${ctx.money(t.total)}</span></div>`)
  if (t.amountPaid > 0) {
    rows.push(
      `<div class="tr tr-paid"><span>Amount Paid</span><span class="num">-${ctx.money(t.amountPaid)}</span></div>`
    )
  }
  if (t.credited > 0) {
    rows.push(
      `<div class="tr tr-paid tr-credit"><span>Credit Applied</span><span class="num">-${ctx.money(t.credited)}</span></div>`
    )
  }
  if (t.amountPaid > 0 || t.credited > 0) {
    rows.push(
      `<div class="tr tr-balance"><span>Balance Due</span><span class="num">${ctx.money(t.balanceDue)}</span></div>`
    )
  }
  return rows.join("")
}

function kv(label: string, value: string, mono = false): string {
  if (!value) return ""
  return `<div class="kv"><span class="k">${label}</span><span class="v${mono ? " mono" : ""}">${value}</span></div>`
}

function bankDetails(ctx: Ctx): string {
  const b = ctx.payment.bank
  if (!b) return ""
  return `<div class="pay-method">
    <div class="pay-method-title">Bank Transfer</div>
    ${kv("Bank", b.name)}
    ${kv("Account Name", b.accountName)}
    ${kv("Account No.", b.accountNumber, true)}
    ${kv("IFSC / Routing", b.routing, true)}
    ${kv("SWIFT / BIC", b.swift, true)}
  </div>`
}

function upiDetails(ctx: Ctx, opts: { qr?: boolean } = { qr: true }): string {
  const u = ctx.payment.upi
  if (!u) return ""
  return `<div class="pay-method">
    <div class="pay-method-title">UPI</div>
    <div class="upi">
      ${opts.qr ? `<img class="qr" src="${u.qr}" alt="UPI QR code" width="88" height="88">` : ""}
      <div>
        ${kv("UPI ID", u.id, true)}
        ${opts.qr ? `<div class="hint">Scan the QR code with any UPI app to pay.</div>` : ""}
      </div>
    </div>
  </div>`
}

function paypalDetails(ctx: Ctx): string {
  const email = ctx.payment.paypal
  if (!email) return ""
  return `<div class="pay-method">
    <div class="pay-method-title">PayPal</div>
    ${kv("Email", email)}
  </div>`
}

function otherDetails(ctx: Ctx): string {
  const text = ctx.payment.other
  if (!text) return ""
  return `<div class="pay-method">
    <div class="pay-method-title">Other</div>
    <div class="pre">${text}</div>
  </div>`
}

function paymentBlock(ctx: Ctx, opts: { qr?: boolean; title?: string } = {}): string {
  if (!ctx.payment.show) return ""
  return `<section class="payment avoid-break">
    <div class="section-title">${opts.title ?? "Payment Information"}</div>
    <div class="pay-grid">
      ${bankDetails(ctx)}
      ${upiDetails(ctx, { qr: opts.qr !== false })}
      ${paypalDetails(ctx)}
      ${otherDetails(ctx)}
    </div>
  </section>`
}

function notesBlock(ctx: Ctx): string {
  const parts: string[] = []
  if (ctx.notes) {
    parts.push(
      `<section class="notes avoid-break"><div class="section-title">Notes</div><div class="pre notes-text">${ctx.notes}</div></section>`
    )
  }
  if (ctx.terms) {
    parts.push(
      `<section class="notes avoid-break"><div class="section-title">${ctx.termsLabel}</div><div class="pre notes-text">${ctx.terms}</div></section>`
    )
  }
  return parts.join("")
}

/** The due / valid-until date as shown; an invoice without a due date is due on receipt. */
function secondaryDateText(ctx: Ctx, style: DateStyle): string {
  if (ctx.secondaryDate.value) return formatDate(ctx.secondaryDate.value, style)
  return ctx.isQuote ? "" : "On receipt"
}

function metaRows(ctx: Ctx, style: DateStyle, opts: { numberLabel?: string } = {}): string {
  const numberLabel = opts.numberLabel ?? `${ctx.label} No.`
  const rows = [
    `<div class="meta-row"><span class="meta-k">${numberLabel}</span><span class="meta-v">${ctx.number}</span></div>`,
    `<div class="meta-row"><span class="meta-k">Date</span><span class="meta-v">${ctx.issueDate(style)}</span></div>`,
  ]
  const due = secondaryDateText(ctx, style)
  if (due) {
    rows.push(
      `<div class="meta-row meta-secondary"><span class="meta-k">${ctx.secondaryDate.label}</span><span class="meta-v">${due}</span></div>`
    )
  }
  return rows.join("")
}

// ---------------------------------------------------------------------------
// Page shell
// ---------------------------------------------------------------------------

const BASE_CSS = `
@page { size: A4; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html { width: 210mm; }
body {
  width: 210mm;
  min-height: 297mm;
  font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif;
  font-size: 11.5px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}
img { max-width: 100%; }
a { color: inherit; text-decoration: none; }
.pre { white-space: pre-line; overflow-wrap: anywhere; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; font-size: 0.95em; }
.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.avoid-break { break-inside: avoid; page-break-inside: avoid; }

/* Page shell: thead/tfoot spacers repeat on every printed page */
table.page-shell { width: 100%; border-collapse: collapse; border-spacing: 0; }
table.page-shell > thead > tr > td,
table.page-shell > tfoot > tr > td,
table.page-shell > tbody > tr > td { padding: 0; vertical-align: top; }
.page-top { height: 12mm; }
.page-bottom { height: 12mm; }
.page-body { width: 100%; }

/* Line items */
table.items { width: 100%; border-collapse: collapse; table-layout: fixed; }
table.items thead { display: table-header-group; }
table.items tr { break-inside: avoid; page-break-inside: avoid; }
table.items th, table.items td { vertical-align: top; overflow-wrap: anywhere; }
table.items th { font-weight: 600; text-align: left; }
table.items th.num, table.items td.num { text-align: right; }
table.items td.c-empty { text-align: center; font-style: italic; opacity: 0.6; padding: 12px; }
.item-name { font-weight: 600; }
.item-desc { font-size: 10.5px; opacity: 0.75; margin-top: 2px; }

/* Totals */
.totals { break-inside: avoid; page-break-inside: avoid; }
.totals .tr { display: flex; justify-content: space-between; gap: 16px; padding: 5px 0; }
.totals .tr-total { font-weight: 700; }

/* Payment & notes */
.pay-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(60mm, 1fr)); gap: 12px 24px; }
.pay-method-title { font-weight: 600; margin-bottom: 4px; }
.kv { display: flex; gap: 6px; line-height: 1.6; }
.kv .k { opacity: 0.65; flex: 0 0 auto; }
.kv .v { flex: 1; overflow-wrap: anywhere; }
.upi { display: flex; gap: 12px; align-items: flex-start; }
.upi .qr { width: 88px; height: 88px; flex: 0 0 auto; background: #fff; padding: 4px; border-radius: 4px; }
.hint { font-size: 10px; opacity: 0.6; margin-top: 4px; }
.notes-text { font-size: 11px; }

/* Meta rows */
.meta-row { display: flex; justify-content: flex-end; gap: 10px; }
.meta-k { opacity: 0.65; }
.meta-v { font-weight: 600; }

/* On screen (preview iframe) there are no pages: fixed decorations span the whole document */
@media screen {
  body { position: relative; }
  .screen-span { position: absolute !important; height: auto !important; bottom: 0 !important; }
}

/* Status badge */
.status-badge { display: inline-block; font-size: 9.5px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; padding: 3px 8px; border-radius: 999px; vertical-align: middle; }
.status-paid { background: #dcfce7; color: #166534; }
.status-overdue { background: #fee2e2; color: #991b1b; }
.status-cancelled { background: #e5e7eb; color: #374151; }
`

interface ShellOptions {
  title: string
  css: string
  body: string
  /** Markup placed outside the page shell (fixed decorations). */
  fixed?: string
  bodyClass?: string
  /** Google Fonts stylesheet; defaults to Inter only. */
  fontUrl?: string
}

function shell({ title, css, body, fixed = "", bodyClass = "", fontUrl = FONT_URL }: ShellOptions): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="${fontUrl}" rel="stylesheet">
<style>${BASE_CSS}${css}</style>
</head>
<body class="${bodyClass}">
${fixed}
<table class="page-shell">
  <thead><tr><td class="page-top"></td></tr></thead>
  <tfoot><tr><td class="page-bottom"></td></tr></tfoot>
  <tbody><tr><td class="page-body">${body}</td></tr></tbody>
</table>
</body>
</html>`
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * @param colors Optional primary/accent overrides for the template. Invalid values
 *   fall back to the template's defaults, so callers can pass user input straight in.
 */
export function generateDocumentHTML(
  document: DocumentWithItems,
  profile: TemplateProfile | null | undefined,
  template: TemplateType = "classic",
  colors?: Partial<TemplateColors> | null
): string {
  const ctx = buildContext(document, profile, resolveTemplateColors(template, colors))
  switch (template) {
    case "minimal":
      return minimalTemplate(ctx)
    case "tax":
      return taxTemplate(ctx)
    case "cgst_sgst":
    case "igst":
    case "cgst_utgst":
      return gstTemplate(ctx, template)
    case "dark":
      return darkTemplate(ctx)
    case "executive":
      return executiveTemplate(ctx)
    case "bold":
      return boldTemplate(ctx)
    case "studio":
      return studioTemplate(ctx)
    case "ledger":
      return ledgerTemplate(ctx)
    case "aurora":
      return auroraTemplate(ctx)
    case "monogram":
      return monogramTemplate(ctx)
    default:
      return classicTemplate(ctx)
  }
}

export function documentFileName(document: Pick<Document, "type" | "number">): string {
  const label = document.type === "quotation" ? "Quotation" : "Invoice"
  const safeNumber = String(document.number || "draft").replace(/[^A-Za-z0-9._-]+/g, "-")
  return `${label}-${safeNumber}.pdf`
}

// ---------------------------------------------------------------------------
// Classic
// ---------------------------------------------------------------------------

/** "₹48.99 due 5 February 2022" style summary used in the classic headline and footer. */
function amountSummary(ctx: Ctx): string {
  const t = ctx.totals
  const date = ctx.secondaryDate.value ? formatDate(ctx.secondaryDate.value, "long") : ""
  if (ctx.isQuote) return date ? `${ctx.money(t.total)} valid until ${date}` : ctx.money(t.total)
  if (t.balanceDue <= 0 && t.total > 0) return `${ctx.money(t.total)} paid`
  return date ? `${ctx.money(t.balanceDue)} due ${date}` : `${ctx.money(t.balanceDue)} due on receipt`
}

function classicTemplate(ctx: Ctx): string {
  const c = ctx.colors
  const t = ctx.totals
  const css = `
body { color: #1a1a1a; background: #ffffff; font-size: 12px; }
.top-bar { position: absolute; top: 0; left: 0; right: 0; height: 6px; background: ${c.accent}; }
.wrap { padding: 4mm 18mm 0; }
.header { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; margin-bottom: 18px; }
.title-row { display: flex; align-items: center; gap: 10px; }
.title { font-size: 30px; font-weight: 700; letter-spacing: -0.5px; line-height: 1.1; color: ${ink(c.primary)}; }
.logo { max-height: ${ctx.logoPx(56)}; max-width: ${ctx.logoPx(160)}; object-fit: contain; display: block; }
.monogram { width: ${ctx.logoPx(48)}; height: ${ctx.logoPx(48)}; border-radius: 999px; background: ${c.accent}; color: ${contrastText(c.accent)}; display: flex; align-items: center; justify-content: center; font-size: ${ctx.logoPx(24)}; font-weight: 800; }
.meta { display: grid; grid-template-columns: max-content 1fr; gap: 2px 12px; margin-bottom: 34px; }
.meta .strong { font-weight: 600; }
.parties { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-bottom: 30px; }
.party-name { font-weight: 600; }
.party-line { color: #1a1a1a; }
.party-label { font-weight: 600; }
.headline { display: flex; align-items: center; gap: 10px; font-size: 20px; font-weight: 700; letter-spacing: -0.2px; color: ${ink(c.primary)}; margin-bottom: 14px; }
.memo { margin-bottom: 30px; }
table.items { margin-bottom: 4px; }
table.items th { padding: 0 8px 6px 0; font-size: 11px; font-weight: 400; color: #1a1a1a; border-bottom: 1px solid ${c.primary}; }
table.items th.num, table.items td.num { text-align: left; }
table.items th:last-child, table.items td:last-child { text-align: right; padding-right: 0; }
table.items td { padding: 10px 8px 10px 0; }
.totals-wrap { display: flex; justify-content: flex-end; margin-bottom: 40px; }
.totals { width: 50%; }
.totals .tr { padding: 9px 0; border-top: 1px solid #e6e6e6; }
.totals .tr-total { font-weight: 400; }
.totals.is-quote .tr-total { font-weight: 600; }
.totals .tr-discount .num { color: #dc2626; }
.totals .tr-paid .num { color: #16a34a; }
.totals .tr-balance { font-weight: 600; }
.lower { border-top: 1px solid #e6e6e6; padding-top: 22px; }
.section-title { font-weight: 600; margin-bottom: 4px; }
.payment { margin-bottom: 22px; }
.pay-method-title { font-weight: 400; color: #6b7280; }
.kv .k { width: 30mm; opacity: 1; }
.kv .mono { font-family: inherit; font-size: inherit; font-variant-numeric: tabular-nums; }
.notes { margin-bottom: 18px; }
.notes-text { font-size: 12px; }
.footer { margin-top: 26px; font-size: 11px; color: #1a1a1a; }
`

  const initial = /^[\p{L}\p{N}]/u.exec(ctx.company.name)?.[0].toUpperCase() ?? ""
  const mark = ctx.logo
    ? `<img class="logo" src="${ctx.logo}" alt="Logo"${logoStyle(ctx)}>`
    : initial
      ? `<div class="monogram">${initial}</div>`
      : ""

  const totals = `${totalsRows(ctx)}${
    !ctx.isQuote && t.amountPaid <= 0 && t.credited <= 0
      ? `<div class="tr tr-balance"><span>Amount due</span><span class="num">${ctx.money(t.balanceDue)}</span></div>`
      : ""
  }`

  const terms = ctx.terms
    ? `<section class="notes avoid-break"><div class="section-title">${ctx.termsLabel}</div><div class="pre notes-text">${ctx.terms}</div></section>`
    : ""

  const body = `<div class="wrap">
  <header class="header">
    <div class="title-row"><div class="title">${ctx.label}</div>${ctx.statusBadge}</div>
    ${mark}
  </header>

  <div class="meta">
    <span class="strong">${ctx.label} number</span><span class="strong">${ctx.number}</span>
    <span>Date of issue</span><span>${ctx.issueDate("long")}</span>
    ${
      secondaryDateText(ctx, "long")
        ? `<span>${ctx.isQuote ? "Valid until" : "Date due"}</span><span>${secondaryDateText(ctx, "long")}</span>`
        : ""
    }
  </div>

  <section class="parties avoid-break">
    <div>
      <div class="party-name">${ctx.company.name}</div>
      ${partyLines(ctx.company)}
    </div>
    <div>
      <div class="party-label">Bill to</div>
      <div>${ctx.client.name}</div>
      ${partyLines(ctx.client)}
    </div>
  </section>

  <div class="headline">${amountSummary(ctx)}</div>
  <div class="memo pre">${ctx.notes || "Thank you for your business!"}</div>

  ${itemsTable(ctx, { labels: { item: "Description", rate: "Unit price" } })}

  <div class="totals-wrap"><div class="totals${ctx.isQuote ? " is-quote" : ""}">${totals}</div></div>

  ${
    ctx.payment.show || terms
      ? `<div class="lower">${paymentBlock(ctx, { title: "Payment details" })}${terms}</div>`
      : ""
  }

  <footer class="footer">${ctx.number} · ${amountSummary(ctx)}</footer>
</div>`

  return shell({ title: `${ctx.label} ${ctx.number}`, css, body, fixed: `<div class="top-bar"></div>` })
}

// ---------------------------------------------------------------------------
// Minimal
// ---------------------------------------------------------------------------

function minimalTemplate(ctx: Ctx): string {
  const c = ctx.colors
  const primary = ink(c.primary)
  const accent = ink(c.accent)
  const due = amountDue(ctx)
  const dueDate = secondaryDateText(ctx, "short")
  const css = `
html, body { background: #f5f5f0; }
body { color: #1a1a1a; }
.wrap { padding: 0 18mm; }
.label, .section-title, table.items th { font-size: 9.5px; font-weight: 600; letter-spacing: 1.8px; text-transform: uppercase; color: #8a8a80; }
.header { display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; margin-bottom: 22px; }
.logo { max-height: ${ctx.logoPx(44)}; max-width: ${ctx.logoPx(150)}; object-fit: contain; display: block; margin-bottom: 16px; }
.title { font-size: 52px; font-weight: 900; letter-spacing: -2px; line-height: 0.95; color: ${primary}; }
.header-side { text-align: right; padding-bottom: 4px; }
.header-side .company { font-size: 12px; font-weight: 600; color: #1a1a1a; }
.header-side .status-badge { margin-top: 8px; }

.facts { display: grid; grid-template-columns: 1fr 1fr 1fr 1.5fr; border-top: 2px solid ${c.primary}; border-bottom: 1px solid #d9d9ce; margin-bottom: 30px; }
.fact { padding: 12px 0 13px; }
.fact + .fact { padding-left: 14px; border-left: 1px solid #e3e3d9; }
.fact-v { font-size: 12.5px; font-weight: 600; color: #1a1a1a; margin-top: 4px; }
.fact-due { text-align: right; }
.fact-due .fact-v { font-size: 24px; font-weight: 800; letter-spacing: -0.6px; line-height: 1.1; color: ${primary}; font-variant-numeric: tabular-nums; }

.parties { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; margin-bottom: 30px; }
.party { padding-left: 14px; border-left: 2px solid #d9d9ce; }
.party-client { border-left-color: ${c.accent}; }
.label { margin-bottom: 8px; }
.party-client .label { color: ${accent}; }
.party-name { font-weight: 700; font-size: 13.5px; margin-bottom: 2px; }
.party-line { font-size: 11px; color: #666; }
.party-gst { color: #1a1a1a; margin-top: 3px; }

table.items { margin-bottom: 20px; }
table.items th { padding: 0 0 9px; border-bottom: 2px solid ${c.primary}; }
table.items th.num, table.items td.num { padding-left: 10px; }
table.items td { padding: 12px 0; border-bottom: 1px solid #e0e0d6; }
table.items td.num { color: #666; }
table.items td.c-amount { color: #1a1a1a; font-weight: 600; }
.item-desc { color: #999; opacity: 1; }

.totals-wrap { display: flex; justify-content: flex-end; margin-bottom: 30px; }
.totals { width: 74mm; }
.totals .tr { color: #666; }
.totals .tr .num { color: #1a1a1a; }
.totals .tr-discount, .totals .tr-discount .num { color: #dc2626; }
.totals .tr-total { border-top: 2px solid ${c.primary}; margin-top: 8px; padding-top: 12px; font-size: 18px; font-weight: 800; letter-spacing: -0.3px; color: ${primary}; }
.totals .tr-total .num { color: ${primary}; }
.totals .tr-paid, .totals .tr-paid .num { color: #15803d; }
.totals .tr-balance { font-weight: 700; color: ${accent}; border-top: 1px solid #d9d9ce; margin-top: 4px; padding-top: 8px; }
.totals .tr-balance .num { color: ${accent}; }

.payment { background: #ecece4; border-radius: 10px; padding: 16px 18px; margin-bottom: 22px; }
.payment .section-title { color: ${primary}; margin-bottom: 10px; }
.pay-method { font-size: 11px; }
.kv .k { color: #999; opacity: 1; }
.kv .v { color: #444; }
.notes { margin-bottom: 16px; }
.section-title { margin-bottom: 6px; }
.notes-text { color: #444; }
.footer { margin-top: 28px; padding-top: 14px; border-top: 1px solid #d4d4c8; display: flex; justify-content: space-between; font-size: 10.5px; color: #999; }
`

  const body = `<div class="wrap">
  <header class="header">
    <div>
      ${ctx.logo ? `<img class="logo" src="${ctx.logo}" alt="Logo"${logoStyle(ctx)}>` : ""}
      <div class="title">${ctx.label}</div>
    </div>
    <div class="header-side">
      <div class="company">${ctx.company.name}</div>
      ${ctx.statusBadge}
    </div>
  </header>

  <section class="facts avoid-break">
    <div class="fact"><div class="label">Number</div><div class="fact-v">${ctx.number}</div></div>
    <div class="fact"><div class="label">Issued</div><div class="fact-v">${ctx.issueDate("short")}</div></div>
    <div class="fact fact-secondary"><div class="label">${ctx.secondaryDate.label}</div><div class="fact-v">${dueDate || "—"}</div></div>
    <div class="fact fact-due"><div class="label">${due.label}</div><div class="fact-v">${ctx.money(due.amount)}</div></div>
  </section>

  <section class="parties avoid-break">
    <div class="party">
      <div class="label">From</div>
      <div class="party-name">${ctx.company.name}</div>
      ${partyLines(ctx.company)}
    </div>
    <div class="party party-client">
      <div class="label">Billed To</div>
      <div class="party-name">${ctx.client.name}</div>
      ${partyLines(ctx.client)}
    </div>
  </section>

  ${itemsTable(ctx)}

  <div class="totals-wrap"><div class="totals">${totalsRows(ctx)}</div></div>

  ${paymentBlock(ctx)}
  ${notesBlock(ctx)}

  <footer class="footer"><span>Thank you for your business!</span><span>${ctx.company.name}</span></footer>
</div>`

  return shell({ title: `${ctx.label} ${ctx.number}`, css, body })
}

// ---------------------------------------------------------------------------
// Tax invoice (GST focused)
// ---------------------------------------------------------------------------

/** Taxable value and tax grouped by rate, for the GST summary on the tax template. */
function taxBreakdown(ctx: Ctx): { rate: number; taxable: number; tax: number }[] {
  if (!ctx.includeTax) return []
  const groups = new Map<number, { rate: number; taxable: number; tax: number }>()
  for (const item of ctx.items) {
    const rate = num(item.tax_percent) ?? 0
    if (rate <= 0) continue
    const taxable = (num(item.quantity) ?? 0) * (num(item.rate) ?? 0)
    const group = groups.get(rate) ?? { rate, taxable: 0, tax: 0 }
    group.taxable += taxable
    group.tax += (taxable * rate) / 100
    groups.set(rate, group)
  }
  return [...groups.values()].sort((a, b) => a.rate - b.rate)
}

/** Stylesheet for the framed tax-invoice layout, shared by the Tax Invoice and the GST split templates. */
function taxCss(ctx: Ctx): string {
  const c = ctx.colors
  const accentDark = shade(ink(c.accent), 0.2)
  const accentTint = tint(c.accent, 0.92)
  const accentBorder = tint(c.accent, 0.7)
  const primaryText = contrastText(c.primary)
  return `
body { color: #1f2937; background: #ffffff; }
.frame { position: fixed; top: 6mm; left: 6mm; right: 6mm; bottom: 6mm; border: 1.5px solid ${c.accent}; pointer-events: none; }
@media screen { .frame.screen-span { bottom: 6mm !important; } }
.page-top, .page-bottom { height: 14mm; }
.wrap { padding: 0 16mm; }

.header { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; padding-bottom: 14px; margin-bottom: 18px; border-bottom: 2px solid ${c.accent}; }
.brand { display: flex; gap: 14px; align-items: flex-start; }
.logo { max-height: ${ctx.logoPx(50)}; max-width: ${ctx.logoPx(150)}; object-fit: contain; display: block; }
.company-name { font-size: 20px; font-weight: 800; line-height: 1.2; letter-spacing: -0.2px; }
.company-line { font-size: 11px; color: #4b5563; }
.contact { text-align: right; font-size: 11px; color: #4b5563; }
.gst-chip { display: inline-block; font-size: 10.5px; font-weight: 700; letter-spacing: 0.5px; color: ${accentDark}; background: ${accentTint}; border: 1px solid ${accentBorder}; border-radius: 4px; padding: 4px 10px; margin-bottom: 6px; }
.gst-chip span { font-weight: 500; color: ${ink(c.accent)}; margin-right: 4px; }

.grid { display: grid; grid-template-columns: 1.15fr 1fr; gap: 16px; margin-bottom: 18px; }
.box { border: 1px solid #d1d5db; border-radius: 6px; overflow: hidden; }
.box-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; min-height: 28px; padding: 5px 12px; background: #f3f4f6; border-bottom: 1px solid #d1d5db; font-size: 9.5px; font-weight: 800; letter-spacing: 1.5px; text-transform: uppercase; color: #374151; }
.box-head.dark { background: ${c.primary}; color: ${primaryText}; border-bottom-color: ${c.primary}; }
.box-body { padding: 10px 12px; }
.client-name { font-size: 14px; font-weight: 700; }
.party-line { font-size: 11px; color: #4b5563; }
.party-gst { color: #1f2937; font-weight: 600; margin-top: 3px; }
.details { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 14px; }
.detail-k { font-size: 9.5px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; color: #6b7280; }
.detail-v { font-size: 12.5px; font-weight: 700; margin-top: 1px; }
.detail-v.due { color: ${ink(c.accent)}; }
.status-badge { padding: 2px 8px; font-size: 9px; }

table.items { margin-bottom: 18px; border: 1px solid #d1d5db; }
table.items th { padding: 8px 10px; font-size: 10.5px; font-weight: 700; color: #1f2937; background: #f3f4f6; border-bottom: 2px solid ${c.primary}; border-right: 1px solid #e5e7eb; }
table.items td { padding: 9px 10px; border-bottom: 1px solid #e5e7eb; border-right: 1px solid #e5e7eb; }
table.items tbody tr:nth-child(even) td { background: #fafafa; }
table.items th:last-child, table.items td:last-child { border-right: 0; }
table.items tbody tr:last-child td { border-bottom: 0; }
table.items td.c-index { text-align: center; color: #6b7280; }
table.items td.c-amount { font-weight: 700; }

.summary { display: grid; grid-template-columns: 1fr 78mm; gap: 24px; margin-bottom: 20px; }
.section-title { font-size: 10px; font-weight: 800; letter-spacing: 1.2px; text-transform: uppercase; color: #6b7280; margin-bottom: 6px; }
.words { border: 1px dashed #d1d5db; border-radius: 6px; padding: 10px 12px; margin-bottom: 12px; }
.words .section-title { margin-bottom: 3px; }
.words-text { font-size: 11.5px; font-weight: 600; color: #111827; }
table.taxes { width: 100%; border-collapse: collapse; font-size: 10.5px; }
table.taxes th { font-weight: 700; color: #6b7280; text-align: left; padding: 4px 6px; border-bottom: 1px solid #d1d5db; font-size: 9.5px; letter-spacing: 0.8px; text-transform: uppercase; }
table.taxes td { padding: 4px 6px; border-bottom: 1px solid #f3f4f6; color: #374151; }
table.taxes th.num, table.taxes td.num { text-align: right; }
table.taxes tfoot td { font-weight: 700; color: #111827; border-top: 1px solid #d1d5db; border-bottom: 0; }
.totals .tr { font-size: 11.5px; color: #4b5563; padding: 5px 0; }
.totals .tr .num { color: #111827; }
.totals .tr-tax span:first-child { color: ${ink(c.accent)}; font-weight: 600; }
.totals .tr-discount, .totals .tr-discount .num { color: #4b5563; }
.totals .tr-total { margin-top: 6px; padding: 10px 0; border-top: 2px solid ${c.primary}; border-bottom: 2px solid ${c.primary}; font-size: 14px; color: #111827; }
.totals .tr-total span:first-child { text-transform: uppercase; letter-spacing: 1px; }
.totals .tr-paid, .totals .tr-paid .num { color: #15803d; }
.totals .tr-balance { font-weight: 800; color: ${accentDark}; background: ${accentTint}; padding: 8px 10px; margin-top: 6px; border-radius: 4px; }
.totals .tr-balance .num { color: ${accentDark}; }

.payment { border: 1px solid #d1d5db; border-radius: 6px; padding: 12px 14px; margin-bottom: 16px; }
.payment .section-title { color: #1f2937; }
.pay-method { font-size: 11px; }
.kv .k { color: #6b7280; }
.notes { margin-bottom: 14px; }
.notes-text { color: #374151; }

.footer { display: grid; grid-template-columns: 1fr auto; gap: 24px; align-items: end; padding-top: 14px; border-top: 1px solid #d1d5db; margin-top: 20px; break-inside: avoid; page-break-inside: avoid; }
.declaration { font-size: 10px; color: #6b7280; line-height: 1.5; }
.declaration strong { color: #374151; }
.signatory { text-align: center; min-width: 60mm; }
.sign-for { font-size: 11px; font-weight: 700; color: #111827; }
.sign-space { height: 44px; }
.sign-line { border-top: 1px solid #6b7280; padding-top: 5px; font-size: 10px; font-weight: 600; letter-spacing: 1px; text-transform: uppercase; color: #4b5563; }
`
}

/** Declaration and signature block that closes the tax-invoice layouts. */
function taxFooter(ctx: Ctx): string {
  return `<footer class="footer">
    <div class="declaration">
      <div><strong>Declaration:</strong> We declare that this ${ctx.isQuote ? "quotation" : "invoice"} shows the actual price of the goods/services described and that all particulars are true and correct.</div>
      <div style="margin-top:4px">This is a computer-generated document.</div>
    </div>
    <div class="signatory">
      <div class="sign-for">For ${ctx.company.name}</div>
      <div class="sign-space"></div>
      <div class="sign-line">Authorised Signatory</div>
    </div>
  </footer>`
}

function taxTemplate(ctx: Ctx): string {
  const css = taxCss(ctx)
  const breakdown = taxBreakdown(ctx)
  const taxesTable =
    breakdown.length > 0
      ? `<table class="taxes">
      <thead><tr><th>GST rate</th><th class="num">Taxable value</th><th class="num">Tax</th></tr></thead>
      <tbody>${breakdown
        .map(
          (g) =>
            `<tr><td>${formatQty(g.rate)}%</td><td class="num">${ctx.money(g.taxable)}</td><td class="num">${ctx.money(g.tax)}</td></tr>`
        )
        .join("")}</tbody>
      ${
        breakdown.length > 1
          ? `<tfoot><tr><td>Total</td><td class="num">${ctx.money(breakdown.reduce((s, g) => s + g.taxable, 0))}</td><td class="num">${ctx.money(breakdown.reduce((s, g) => s + g.tax, 0))}</td></tr></tfoot>`
          : ""
      }
    </table>`
      : ""

  const details = [
    `<div><div class="detail-k">${ctx.label} No.</div><div class="detail-v">${ctx.number}</div></div>`,
    `<div><div class="detail-k">Date</div><div class="detail-v">${ctx.issueDate("numeric")}</div></div>`,
    secondaryDateText(ctx, "numeric")
      ? `<div><div class="detail-k">${ctx.secondaryDate.label}</div><div class="detail-v due">${secondaryDateText(ctx, "numeric")}</div></div>`
      : "",
    `<div><div class="detail-k">Currency</div><div class="detail-v">${esc(ctx.currency)}</div></div>`,
  ].join("")

  const contactLines = [ctx.company.email, ctx.company.phone].filter(Boolean)

  const body = `<div class="wrap">
  <header class="header">
    <div class="brand">
      ${ctx.logo ? `<img class="logo" src="${ctx.logo}" alt="Logo"${logoStyle(ctx)}>` : ""}
      <div>
        <div class="company-name">${ctx.company.name}</div>
        ${ctx.company.address ? `<div class="company-line pre">${ctx.company.address}</div>` : ""}
      </div>
    </div>
    <div class="contact">
      ${ctx.company.gst ? `<div class="gst-chip"><span>GSTIN</span>${ctx.company.gst}</div>` : ""}
      ${contactLines.map((line) => `<div>${line}</div>`).join("")}
    </div>
  </header>

  <section class="grid avoid-break">
    <div class="box">
      <div class="box-head">Bill To</div>
      <div class="box-body">
        <div class="client-name">${ctx.client.name}</div>
        ${partyLines(ctx.client, { gstLabel: "GSTIN" })}
      </div>
    </div>
    <div class="box">
      <div class="box-head dark"><span>${ctx.label}</span>${ctx.statusBadge}</div>
      <div class="box-body details">${details}</div>
    </div>
  </section>

  ${itemsTable(ctx, { index: true, labels: { item: "Description", tax: "GST %" } })}

  <section class="summary avoid-break">
    <div>
      <div class="words">
        <div class="section-title">Amount in words</div>
        <div class="words-text">${amountInWords(ctx.totals.total, ctx.currency)}</div>
      </div>
      ${taxesTable}
    </div>
    <div class="totals">${totalsRows(ctx, { taxLabel: "Tax (GST)" })}</div>
  </section>

  ${paymentBlock(ctx, { title: "Payment Details" })}
  ${notesBlock(ctx)}

  ${taxFooter(ctx)}
</div>`

  return shell({
    title: `${ctx.label} ${ctx.number}`,
    css,
    body,
    fixed: `<div class="frame screen-span"></div>`,
  })
}

// ---------------------------------------------------------------------------
// GST split invoices (CGST + SGST, IGST, CGST + UTGST)
// ---------------------------------------------------------------------------

// State codes are the first two digits of a GSTIN. 25 and 28 are pre-reorganisation codes still seen on old registrations.
const GST_STATES: Record<string, string> = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "25": "Daman and Diu",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "28": "Andhra Pradesh",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
  "97": "Other Territory",
}

/** Union territories without their own legislature charge UTGST where a state would charge SGST. */
const GST_UNION_TERRITORIES = new Set(["04", "25", "26", "31", "35", "38", "97"])

/** The two-digit state code a GSTIN starts with, or null when the value isn't shaped like a GSTIN. */
export function gstStateCode(gstin: string | null | undefined): string | null {
  const match = /^(\d{2})[A-Z0-9]{13}$/i.exec(String(gstin ?? "").trim())
  return match && GST_STATES[match[1]] ? match[1] : null
}

/** "Maharashtra (27)" */
function gstStateLabel(code: string): string {
  return `${GST_STATES[code]} (${code})`
}

/**
 * The split that matches two GSTINs: the same state means CGST with SGST (or UTGST in a union
 * territory), different states mean IGST. Null when either GSTIN is missing, because the place of
 * supply for an unregistered client can't be read off the document.
 */
export function suggestGstSplit(
  sellerGstin: string | null | undefined,
  clientGstin: string | null | undefined
): GstSplit | null {
  const seller = gstStateCode(sellerGstin)
  const client = gstStateCode(clientGstin)
  if (!seller || !client) return null
  if (seller !== client) return "igst"
  return GST_UNION_TERRITORIES.has(seller) ? "cgst_utgst" : "cgst_sgst"
}

const GST_SPLITS: Record<GstSplit, { supply: string; taxes: [string, string] | [string] }> = {
  cgst_sgst: { supply: "Intra-state", taxes: ["CGST", "SGST"] },
  igst: { supply: "Inter-state", taxes: ["IGST"] },
  cgst_utgst: { supply: "Union territory", taxes: ["CGST", "UTGST"] },
}

const toPaise = (amount: number) => Math.round(amount * 100) / 100

/** Splits an amount into the parts shown on the invoice, to the paisa, so the parts always add back up. */
function splitTax(amount: number, parts: number): number[] {
  const whole = toPaise(amount)
  if (parts === 1) return [whole]
  const half = toPaise(whole / 2)
  return [half, toPaise(whole - half)]
}

// "HSN 8471", "SAC: 998314", "(HSN/SAC 998314)": a code typed into a line item's name or description.
const HSN_PATTERN = /[([]?\b(?:HSN|SAC)(?:\s*\/\s*(?:HSN|SAC))?(?:\s*code)?\s*(?:no\.?)?\s*[:#.-]?\s*(\d{4,8})\b[)\]]?/i

/** Pulls an HSN or SAC code out of free text, returning the code and the text without it. */
function extractHsn(text: string): { code: string; rest: string } {
  const match = HSN_PATTERN.exec(text)
  if (!match) return { code: "", rest: text }
  const rest = (text.slice(0, match.index) + text.slice(match.index + match[0].length))
    .split("\n")
    .map((line) => line.replace(/^[\s,;|·-]+|[\s,;|·-]+$/g, ""))
    .filter(Boolean)
    .join("\n")
  return { code: match[1], rest }
}

function gstTemplate(ctx: Ctx, split: GstSplit): string {
  const { supply, taxes } = GST_SPLITS[split]
  const showTax = ctx.includeTax
  const css = `${taxCss(ctx)}
.wrap { padding: 0 12mm; }
.title-bar { text-align: center; font-size: 13px; font-weight: 800; letter-spacing: 3px; text-transform: uppercase; color: #111827; margin-bottom: 12px; }
.title-bar small { display: block; font-size: 9.5px; font-weight: 600; letter-spacing: 1px; color: #6b7280; margin-top: 2px; }
.details { grid-template-columns: 1fr 1fr; }
table.items { font-size: 10.5px; }
table.items th { padding: 7px 6px; font-size: 9.5px; }
table.items td { padding: 8px 6px; }
table.items td.c-hsn { color: #4b5563; font-variant-numeric: tabular-nums; }
.tax-rate { font-size: 9px; color: #6b7280; }
.summary { grid-template-columns: 1fr 74mm; gap: 18px; }
`

  // One row per line item: the taxable value, then the tax split the way this template shows it.
  const rows = ctx.items
    .map((item, i) => {
      const qty = num(item.quantity) ?? 0
      const rate = num(item.rate) ?? 0
      const taxPct = showTax ? (num(item.tax_percent) ?? 0) : 0
      const taxable = qty * rate
      const tax = (taxable * taxPct) / 100
      const total = num(item.line_total) ?? taxable + tax
      const fromName = extractHsn(item.name || "")
      const fromDescription = extractHsn(item.description || "")
      const name = esc(fromName.rest || fromDescription.rest)
      const description = fromName.rest && fromDescription.rest ? esc(fromDescription.rest) : ""
      const taxCells = splitTax(tax, taxes.length)
        .map(
          (amount) =>
            `<td class="num">${ctx.money(amount)}<div class="tax-rate">@ ${formatQty(taxPct / taxes.length)}%</div></td>`
        )
        .join("")
      return `<tr>
        <td class="c-index">${i + 1}</td>
        <td class="c-item"><div class="item-name">${name}</div>${
          description ? `<div class="item-desc pre">${description}</div>` : ""
        }</td>
        <td class="c-hsn">${esc(fromName.code || fromDescription.code)}</td>
        <td class="num">${formatQty(qty)}</td>
        <td class="num">${ctx.money(rate)}</td>
        ${showTax ? `<td class="num">${ctx.money(taxable)}</td>${taxCells}` : ""}
        <td class="num c-amount">${ctx.money(total)}</td>
      </tr>`
    })
    .join("")

  const columnCount = 6 + (showTax ? 1 + taxes.length : 0)
  const taxWidth = taxes.length === 1 ? "24mm" : "21mm"
  const itemsTable = `<table class="items">
    <colgroup>
      <col style="width:7mm">
      <col>
      <col style="width:16mm">
      <col style="width:11mm">
      <col style="width:${showTax ? "22mm" : "30mm"}">
      ${showTax ? `<col style="width:24mm">${taxes.map(() => `<col style="width:${taxWidth}">`).join("")}` : ""}
      <col style="width:${showTax ? "25mm" : "34mm"}">
    </colgroup>
    <thead><tr>
      <th class="c-index">#</th>
      <th class="c-item">Description</th>
      <th>HSN/SAC</th>
      <th class="num">Qty</th>
      <th class="num">Rate</th>
      ${showTax ? `<th class="num">Taxable value</th>${taxes.map((tax) => `<th class="num">${tax}</th>`).join("")}` : ""}
      <th class="num">Total</th>
    </tr></thead>
    <tbody>${rows || `<tr><td class="c-empty" colspan="${columnCount}">No line items</td></tr>`}</tbody>
  </table>`

  // Tax per rate, split the same way as the line items. The column totals are the sums of the rows
  // above them, so the table always adds up on the page.
  const breakdown = taxBreakdown(ctx).map((g) => ({ ...g, parts: splitTax(g.tax, taxes.length) }))
  const columnTotals = taxes.map((_, i) => toPaise(breakdown.reduce((sum, g) => sum + g.parts[i], 0)))
  const summaryRow = (label: string, taxable: number, parts: number[], rate?: number) =>
    `<tr><td>${label}</td><td class="num">${ctx.money(taxable)}</td>${parts
      .map(
        (amount) =>
          `<td class="num">${ctx.money(amount)}${
            rate === undefined ? "" : ` <span class="tax-rate">@ ${formatQty(rate / taxes.length)}%</span>`
          }</td>`
      )
      .join("")}${
      taxes.length > 1 ? `<td class="num">${ctx.money(parts.reduce((sum, amount) => sum + amount, 0))}</td>` : ""
    }</tr>`
  const taxesTable =
    breakdown.length > 0
      ? `<table class="taxes">
      <thead><tr><th>GST rate</th><th class="num">Taxable value</th>${taxes
        .map((tax) => `<th class="num">${tax}</th>`)
        .join("")}${taxes.length > 1 ? `<th class="num">Total tax</th>` : ""}</tr></thead>
      <tbody>${breakdown.map((g) => summaryRow(`${formatQty(g.rate)}%`, g.taxable, g.parts, g.rate)).join("")}</tbody>
      ${
        breakdown.length > 1
          ? `<tfoot>${summaryRow(
              "Total",
              breakdown.reduce((sum, g) => sum + g.taxable, 0),
              columnTotals
            )}</tfoot>`
          : ""
      }
    </table>`
      : ""

  // The totals box shows the same split as the table when the two agree on the tax total (they can
  // differ by a paisa when the saved total was rounded differently); otherwise it splits the saved total.
  const columnSum = columnTotals.reduce((sum, amount) => sum + amount, 0)
  const taxAmounts =
    breakdown.length > 0 && Math.abs(columnSum - ctx.totals.tax) < 0.005
      ? columnTotals
      : splitTax(ctx.totals.tax, taxes.length)

  // The place of supply is the client's state when they are registered. For a supply within one state
  // or territory it is the supplier's own, so that covers clients without a GSTIN too.
  const sellerState = gstStateCode(ctx.company.gst)
  const clientState = gstStateCode(ctx.client.gst)
  const placeOfSupply = clientState ?? (split === "igst" ? null : sellerState)
  const stateLine = (code: string | null) => (code ? `<div class="party-line">State: ${gstStateLabel(code)}</div>` : "")

  const dueText = secondaryDateText(ctx, "numeric")
  const detail = (label: string, value: string, className = "") =>
    `<div><div class="detail-k">${label}</div><div class="detail-v${className}">${value}</div></div>`
  const details = [
    detail(`${ctx.label} No.`, ctx.number),
    detail("Date", ctx.issueDate("numeric")),
    dueText ? detail(ctx.secondaryDate.label, dueText, " due") : "",
    placeOfSupply ? detail("Place of supply", gstStateLabel(placeOfSupply)) : "",
    detail("Supply", supply),
    ctx.currency !== "INR" || !placeOfSupply ? detail("Currency", esc(ctx.currency)) : "",
  ].join("")

  const contactLines = [ctx.company.email, ctx.company.phone].filter(Boolean)

  const body = `<div class="wrap">
  <div class="title-bar">${ctx.isQuote ? "Quotation" : "Tax Invoice"}<small>${supply} supply · ${taxes.join(" + ")}</small></div>

  <header class="header">
    <div class="brand">
      ${ctx.logo ? `<img class="logo" src="${ctx.logo}" alt="Logo"${logoStyle(ctx)}>` : ""}
      <div>
        <div class="company-name">${ctx.company.name}</div>
        ${ctx.company.address ? `<div class="company-line pre">${ctx.company.address}</div>` : ""}
        ${sellerState ? `<div class="company-line">State: ${gstStateLabel(sellerState)}</div>` : ""}
      </div>
    </div>
    <div class="contact">
      ${ctx.company.gst ? `<div class="gst-chip"><span>GSTIN</span>${ctx.company.gst}</div>` : ""}
      ${contactLines.map((line) => `<div>${line}</div>`).join("")}
    </div>
  </header>

  <section class="grid avoid-break">
    <div class="box">
      <div class="box-head">Bill To</div>
      <div class="box-body">
        <div class="client-name">${ctx.client.name}</div>
        ${partyLines(ctx.client, { gstLabel: "GSTIN" })}
        ${stateLine(clientState)}
      </div>
    </div>
    <div class="box">
      <div class="box-head dark"><span>${ctx.label} details</span>${ctx.statusBadge}</div>
      <div class="box-body details">${details}</div>
    </div>
  </section>

  ${itemsTable}

  <section class="summary avoid-break">
    <div>
      <div class="words">
        <div class="section-title">Amount in words</div>
        <div class="words-text">${amountInWords(ctx.totals.total, ctx.currency)}</div>
      </div>
      ${taxesTable}
    </div>
    <div class="totals">${totalsRows(ctx, {
      subtotalLabel: "Taxable value",
      taxRows: taxes.map((label, i) => ({ label, amount: taxAmounts[i] })),
    })}</div>
  </section>

  ${paymentBlock(ctx, { title: "Payment Details" })}
  ${notesBlock(ctx)}

  ${taxFooter(ctx)}
</div>`

  return shell({
    title: `${ctx.label} ${ctx.number}`,
    css,
    body,
    fixed: `<div class="frame screen-span"></div>`,
  })
}

// ---------------------------------------------------------------------------
// Dark
// ---------------------------------------------------------------------------

function darkTemplate(ctx: Ctx): string {
  const c = ctx.colors
  const text = contrastText(c.primary)
  const panel = mixColors(c.primary, text, 0.08)
  const border = mixColors(c.primary, text, 0.18)
  const dim = mixColors(c.primary, text, 0.45)
  const muted = mixColors(c.primary, text, 0.6)
  const soft = mixColors(c.primary, text, 0.85)
  const accent = accentOn(c.primary, c.accent)
  const css = `
html, body { background: ${c.primary}; }
body { color: ${text}; }
.wrap { padding: 0 16mm; }
.header { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; margin-bottom: 26px; padding-bottom: 22px; border-bottom: 1px solid ${border}; }
.brand { display: flex; gap: 14px; align-items: flex-start; }
.logo-box { width: ${ctx.logoPx(56)}; height: ${ctx.logoPx(56)}; background: ${logoBoxColor(ctx.logoBackground)}; border-radius: 8px; display: flex; align-items: center; justify-content: center; padding: 6px; flex: 0 0 auto; }
.logo-box img { max-width: 100%; max-height: 100%; object-fit: contain; }
.company-name { font-size: 16px; font-weight: 700; color: ${text}; }
.party-line { font-size: 11px; color: ${muted}; }
.title { font-size: 34px; font-weight: 900; letter-spacing: 5px; text-transform: uppercase; line-height: 1; color: ${text}; margin-bottom: 10px; }
.title-row { display: flex; justify-content: flex-end; align-items: center; gap: 10px; }
.meta { font-size: 11.5px; color: ${muted}; }
.meta-k { color: ${dim}; opacity: 1; }
.meta-v { color: ${soft}; }
.meta-secondary .meta-v { color: ${accent}; }
.parties { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 26px; }
.panel { background: ${panel}; border: 1px solid ${border}; border-radius: 10px; padding: 14px 16px; }
.panel-due { display: flex; flex-direction: column; justify-content: center; border-left: 3px solid ${c.accent}; }
.due-amount { font-size: 30px; font-weight: 800; letter-spacing: -1px; line-height: 1.1; color: ${accent}; font-variant-numeric: tabular-nums; }
.due-sub { font-size: 11px; color: ${muted}; margin-top: 6px; }
.due-sub strong { color: ${soft}; font-weight: 600; }
.section-title { font-size: 10px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; color: ${dim}; margin-bottom: 8px; }
.party-name { font-size: 13.5px; font-weight: 600; color: ${text}; }
table.items { margin-bottom: 18px; }
table.items th { padding: 9px 8px; font-size: 10px; letter-spacing: 1.4px; text-transform: uppercase; color: ${muted}; border-bottom: 2px solid ${c.accent}; }
table.items td { padding: 11px 8px; border-bottom: 1px solid ${border}; color: ${soft}; }
table.items tbody tr:nth-child(even) td { background: ${panel}; }
table.items td.c-amount { color: ${text}; font-weight: 600; }
.item-name { color: ${text}; }
.item-desc { color: ${muted}; opacity: 1; }
.totals-wrap { display: flex; justify-content: flex-end; margin-bottom: 26px; }
.totals { width: 76mm; }
.totals .tr { color: ${muted}; }
.totals .tr .num { color: ${soft}; }
.totals .tr-discount, .totals .tr-discount .num { color: #f87171; }
.totals .tr-total { border-top: 2px solid ${c.accent}; margin-top: 6px; padding-top: 12px; font-size: 17px; font-weight: 800; color: ${text}; }
.totals .tr-total .num { color: ${accent}; }
.totals .tr-total:has(~ .tr-balance) .num { color: ${text}; }
.totals .tr-paid, .totals .tr-paid .num { color: #4ade80; }
.totals .tr-balance { font-weight: 700; color: ${text}; }
.totals .tr-balance .num { color: ${accent}; }
.payment { background: ${panel}; border: 1px solid ${border}; border-radius: 8px; padding: 14px 16px; margin-bottom: 20px; }
.payment .section-title { color: ${soft}; }
.pay-method { font-size: 11px; color: ${soft}; }
.pay-method-title { color: ${soft}; }
.kv .k { color: ${dim}; opacity: 1; }
.kv .v { color: ${soft}; }
.hint { color: ${dim}; opacity: 1; }
.notes { margin-bottom: 16px; }
.notes-text { color: ${muted}; }
.footer { margin-top: 24px; padding-top: 12px; border-top: 1px solid ${panel}; text-align: center; font-size: 10.5px; color: ${dim}; }
.status-paid { background: #14532d; color: #bbf7d0; }
.status-overdue { background: #7f1d1d; color: #fecaca; }
.status-cancelled { background: ${border}; color: ${soft}; }
`

  const due = amountDue(ctx)
  const dueSub = ctx.secondaryDate.value
    ? `${ctx.isQuote ? "Valid until" : "Due by"} <strong>${formatDate(ctx.secondaryDate.value, "long")}</strong>`
    : ctx.isQuote
      ? ""
      : "Due <strong>on receipt</strong>"

  const body = `<div class="wrap">
  <header class="header">
    <div class="brand">
      ${ctx.logo ? `<div class="logo-box"><img src="${ctx.logo}" alt="Logo"${logoStyle(ctx, { boxed: true })}></div>` : ""}
      <div>
        <div class="company-name">${ctx.company.name}</div>
        ${partyLines(ctx.company)}
      </div>
    </div>
    <div>
      <div class="title-row">${ctx.statusBadge}<div class="title">${ctx.label}</div></div>
      <div class="meta">${metaRows(ctx, "long")}</div>
    </div>
  </header>

  <section class="parties avoid-break">
    <div class="panel">
      <div class="section-title">Bill To</div>
      <div class="party-name">${ctx.client.name}</div>
      ${partyLines(ctx.client)}
    </div>
    <div class="panel panel-due">
      <div class="section-title">${due.label}</div>
      <div class="due-amount">${ctx.money(due.amount)}</div>
      ${dueSub ? `<div class="due-sub">${dueSub}</div>` : ""}
    </div>
  </section>

  ${itemsTable(ctx)}

  <div class="totals-wrap"><div class="totals">${totalsRows(ctx)}</div></div>

  ${paymentBlock(ctx)}
  ${notesBlock(ctx)}

  <footer class="footer">Thank you for your business!</footer>
</div>`

  return shell({ title: `${ctx.label} ${ctx.number}`, css, body })
}

// ---------------------------------------------------------------------------
// Executive (navy sidebar + gold accents)
// ---------------------------------------------------------------------------

function executiveTemplate(ctx: Ctx): string {
  const sidebarWidth = 54 // mm
  const c = ctx.colors
  const onPrimary = contrastText(c.primary)
  const onPrimarySoft = mixColors(onPrimary, c.primary, 0.2)
  const onPrimaryMuted = mixColors(onPrimary, c.primary, 0.3)
  const onPrimaryDim = mixColors(onPrimary, c.primary, 0.45)
  const css = `
body { color: #111827; background: #ffffff; }
.sidebar { position: fixed; top: 0; left: 0; width: ${sidebarWidth}mm; height: 297mm; background: linear-gradient(180deg, ${c.primary} 0%, ${shade(c.primary, 0.3)} 100%); color: ${onPrimary}; padding: 14mm 6mm 12mm; display: flex; flex-direction: column; border-right: 2px solid ${c.accent}; }
.sidebar .logo-strip { background: ${logoBoxColor(ctx.logoBackground)}; margin: -14mm -6mm 16px; padding: 10mm 6mm 7mm; border-bottom: 3px solid ${c.accent}; }
.sidebar .logo-strip img { display: block; max-height: ${ctx.logoPx(48)}; max-width: 100%; object-fit: contain; margin: 0 auto; }
.sidebar .company-name { font-size: 12.5px; font-weight: 700; letter-spacing: 0.5px; text-transform: uppercase; margin-bottom: 6px; line-height: 1.3; }
.sidebar .party-line { font-size: 10px; color: ${onPrimarySoft}; line-height: 1.55; }
.sidebar .party-gst { margin-top: 6px; color: ${onPrimary}; }
.sidebar .gold-rule { width: 28px; height: 2px; background: ${c.accent}; margin: 14px 0; }
.sidebar .side-section { font-size: 9px; letter-spacing: 1.8px; text-transform: uppercase; color: ${accentOn(c.primary, c.accent)}; font-weight: 700; margin-bottom: 6px; }
.sidebar .side-total { font-family: ${SERIF}; font-size: 24px; font-weight: 500; letter-spacing: -0.4px; line-height: 1.15; font-variant-numeric: lining-nums tabular-nums; }
.sidebar .side-muted { font-size: 10px; color: ${onPrimaryMuted}; margin-top: 3px; }
.sidebar .side-pay { font-size: 10px; }
.sidebar .side-pay .pay-method { margin-bottom: 8px; }
.sidebar .side-pay .pay-method-title { font-size: 10px; font-weight: 700; color: ${onPrimary}; margin-bottom: 2px; }
.sidebar .side-pay .kv { flex-direction: column; gap: 0; line-height: 1.45; margin-bottom: 3px; }
.sidebar .side-pay .kv .k { font-size: 8.5px; letter-spacing: 0.6px; text-transform: uppercase; color: ${onPrimaryDim}; opacity: 1; }
.sidebar .side-pay .kv .v { color: ${onPrimary}; }
.sidebar .side-pay .upi { display: block; }
.sidebar .side-pay .hint { display: none; }
.sidebar .side-bottom { margin-top: auto; }
.sidebar .qr-wrap { padding-top: 12px; }
.sidebar .side-foot { margin-top: 14px; padding-top: 10px; border-top: 1px solid ${mixColors(onPrimary, c.primary, 0.75)}; font-size: 9.5px; color: ${onPrimaryMuted}; line-height: 1.5; }
.sidebar .side-foot .thanks { font-family: ${SERIF}; font-style: italic; font-size: 13px; color: ${onPrimary}; margin-bottom: 2px; }
.sidebar .qr-box { background: #ffffff; padding: 6px; border-radius: 6px; width: 32mm; margin: 0 auto; }
.sidebar .qr-box img { display: block; width: 100%; height: auto; }
.sidebar .qr-caption { font-size: 9px; text-align: center; color: ${onPrimaryMuted}; margin-top: 6px; }

.wrap { margin-left: ${sidebarWidth}mm; padding: 0 12mm 0 10mm; }
.header { display: flex; justify-content: space-between; align-items: flex-end; gap: 20px; padding-bottom: 14px; margin-bottom: 20px; border-bottom: 2px solid ${c.accent}; }
.title-row { display: flex; align-items: center; gap: 10px; }
.title { font-family: ${SERIF}; font-size: 40px; font-weight: 500; letter-spacing: -1px; color: ${ink(c.primary)}; line-height: 1; }
.doc-no { text-align: right; font-size: 10px; letter-spacing: 1.5px; text-transform: uppercase; color: #6b7280; }
.doc-no strong { display: block; font-size: 15px; letter-spacing: 0; text-transform: none; color: #111827; margin-top: 2px; }
.meta { font-size: 11px; text-align: right; }
.meta-row { gap: 12px; }
.meta-k { color: #6b7280; opacity: 1; }
.meta-v { color: #111827; min-width: 24mm; text-align: left; }
.meta-secondary .meta-v { color: ${shade(ink(c.accent), 0.15)}; }

.section-title { font-size: 10px; font-weight: 700; letter-spacing: 1.5px; text-transform: uppercase; color: ${ink(c.primary)}; margin-bottom: 8px; display: flex; align-items: center; gap: 8px; }
.section-title::before { content: ""; display: inline-block; width: 3px; height: 12px; background: ${c.accent}; }
.bill-to { display: grid; grid-template-columns: 1.35fr 1fr; gap: 16px; background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 6px; padding: 14px 16px; margin-bottom: 20px; }
.details { border-left: 1px solid #e5e7eb; padding-left: 16px; }
.details .meta-row { justify-content: space-between; font-size: 11px; line-height: 1.9; }
.details .meta-v { min-width: 0; text-align: right; }
.client-name { font-size: 14px; font-weight: 700; }
.party-line { font-size: 11px; color: #6b7280; }

table.items { margin-bottom: 16px; }
table.items th { padding: 9px 8px; font-size: 10px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; color: ${onPrimary}; background: ${c.primary}; border-bottom: 2px solid ${c.accent}; }
table.items th:first-child { border-radius: 6px 0 0 0; }
table.items th:last-child { border-radius: 0 6px 0 0; }
table.items td { padding: 9px 8px; border-bottom: 1px solid #e5e7eb; color: #374151; }
table.items tbody tr:nth-child(even) td { background: #f9fafb; }
table.items td.c-amount { color: ${ink(c.primary)}; font-weight: 700; }

.summary { display: grid; grid-template-columns: 1fr 70mm; gap: 20px; align-items: start; margin-bottom: 20px; }
.words { padding-top: 4px; }
.words-text { font-size: 11px; color: #374151; }
.totals { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 6px; padding: 12px 14px; }
.totals .tr { color: #6b7280; font-size: 11.5px; }
.totals .tr .num { color: #111827; font-weight: 500; }
.totals .tr-discount, .totals .tr-discount .num { color: #dc2626; }
.totals .tr-total { border-top: 2px solid ${c.accent}; margin-top: 6px; padding-top: 10px; font-family: ${SERIF}; font-size: 19px; font-weight: 500; color: ${ink(c.primary)}; }
.totals .tr-total .num { color: ${ink(c.primary)}; font-weight: 600; }
.totals .tr-paid, .totals .tr-paid .num { color: #15803d; }
.totals .tr-balance { font-weight: 700; color: ${onPrimary}; background: ${c.primary}; padding: 8px 10px; margin: 6px -14px -12px; border-radius: 0 0 6px 6px; }
.totals .tr-balance .num { color: ${onPrimary}; }

.notes { margin-bottom: 14px; }
.notes .section-title { color: #6b7280; }
.notes .section-title::before { background: #d1d5db; }
.notes-text { color: #374151; }
.footer { margin-top: 22px; padding-top: 12px; border-top: 1px solid #e5e7eb; display: flex; justify-content: space-between; font-size: 10.5px; color: #9ca3af; }
`

  const settled = ctx.totals.amountPaid > 0 || ctx.totals.credited > 0
  const headline = ctx.isQuote ? "Quoted Total" : settled ? "Balance Due" : "Amount Due"
  const headlineAmount = settled ? ctx.totals.balanceDue : ctx.totals.total

  const sidePayment = ctx.payment.show
    ? `<div class="gold-rule"></div>
  <div class="side-section">Pay To</div>
  <div class="side-pay">
    ${bankDetails(ctx)}
    ${upiDetails(ctx, { qr: false })}
    ${paypalDetails(ctx)}
  </div>`
    : ""

  const sidebar = `<aside class="sidebar screen-span">
  ${ctx.logo ? `<div class="logo-strip"><img src="${ctx.logo}" alt="Logo"${logoStyle(ctx, { boxed: true })}></div>` : ""}
  <div class="company-name">${ctx.company.name}</div>
  ${partyLines(ctx.company)}
  <div class="gold-rule"></div>
  <div class="side-section">${headline}</div>
  <div class="side-total">${ctx.money(headlineAmount)}</div>
  ${secondaryDateText(ctx, "short") ? `<div class="side-muted">${ctx.secondaryDate.label}: ${secondaryDateText(ctx, "short")}</div>` : ""}
  ${sidePayment}
  <div class="side-bottom">
    ${
      ctx.payment.show && ctx.payment.upi
        ? `<div class="qr-wrap"><div class="qr-box"><img src="${ctx.payment.upi.qr}" alt="UPI QR code"></div><div class="qr-caption">Scan to pay via UPI</div></div>`
        : ""
    }
    <div class="side-foot"><div class="thanks">Thank you</div>${ctx.label} ${ctx.number}</div>
  </div>
</aside>`

  const body = `<div class="wrap">
  <header class="header">
    <div class="title-row"><div class="title">${ctx.label}</div>${ctx.statusBadge}</div>
    <div class="doc-no">Number<strong>${ctx.number}</strong></div>
  </header>

  <section class="bill-to avoid-break">
    <div>
      <div class="section-title">Bill To</div>
      <div class="client-name">${ctx.client.name}</div>
      ${partyLines(ctx.client)}
    </div>
    <div class="details">
      <div class="section-title">Details</div>
      <div class="meta-row"><span class="meta-k">Issued</span><span class="meta-v">${ctx.issueDate("short")}</span></div>
      ${secondaryDateText(ctx, "short") ? `<div class="meta-row meta-secondary"><span class="meta-k">${ctx.secondaryDate.label}</span><span class="meta-v">${secondaryDateText(ctx, "short")}</span></div>` : ""}
      <div class="meta-row"><span class="meta-k">Currency</span><span class="meta-v">${esc(ctx.currency)}</span></div>
    </div>
  </section>

  ${itemsTable(ctx, { compact: true })}

  <section class="summary avoid-break">
    <div class="words">
      <div class="section-title">Amount in words</div>
      <div class="words-text">${amountInWords(ctx.totals.total, ctx.currency)}</div>
    </div>
    <div class="totals">${totalsRows(ctx)}</div>
  </section>

  ${notesBlock(ctx)}

  <footer class="footer"><span>${ctx.company.name}</span><span>${[ctx.company.email, ctx.company.phone].filter(Boolean).join(" · ")}</span></footer>
</div>`

  return shell({ title: `${ctx.label} ${ctx.number}`, css, body, fixed: sidebar, fontUrl: SERIF_FONT_URL })
}

// ---------------------------------------------------------------------------
// Bold (black header band + amber accent)
// ---------------------------------------------------------------------------

function boldTemplate(ctx: Ctx): string {
  const c = ctx.colors
  const onPrimary = contrastText(c.primary)
  const bandMuted = mixColors(onPrimary, c.primary, 0.4)
  const bandDim = mixColors(onPrimary, c.primary, 0.55)
  const onPrimaryAccent = accentOn(c.primary, c.accent)
  const css = `
body { color: #111827; background: #ffffff; }
.page-top { height: 10mm; background: ${c.primary}; }
.band { background: ${c.primary}; color: ${onPrimary}; padding: 2mm 16mm 9mm; }
.band-inner { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; }
.logo { max-height: ${ctx.logoPx(46)}; max-width: ${ctx.logoPx(160)}; object-fit: contain; display: block; margin-bottom: 12px; }
.company-name { font-size: 19px; font-weight: 800; letter-spacing: -0.4px; margin-bottom: 4px; }
.band .party-line { font-size: 10.5px; color: ${bandMuted}; }
.title { font-size: 56px; font-weight: 900; letter-spacing: -2.5px; text-transform: uppercase; line-height: 0.9; text-align: right; }
.title .dot { color: ${onPrimaryAccent}; }
.band .meta { margin-top: 12px; font-size: 11px; color: ${bandMuted}; }
.band .meta-k { color: ${bandDim}; opacity: 1; }
.band .meta-v { color: ${onPrimary}; }
.band .meta-secondary .meta-v { color: ${onPrimaryAccent}; }
.accent { height: 6px; background: ${c.accent}; }
.wrap { padding: 10mm 16mm 0; }

.bill-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; margin-bottom: 24px; }
.section-title { font-size: 10px; font-weight: 900; letter-spacing: 2.5px; text-transform: uppercase; color: #9ca3af; margin-bottom: 8px; }
.client-name { font-size: 19px; font-weight: 900; letter-spacing: -0.3px; margin-bottom: 2px; }
.party-line { font-size: 11.5px; color: #6b7280; }
.hero { text-align: right; flex: 0 0 auto; padding-left: 20px; border-left: 4px solid ${c.accent}; }
.hero-amount { font-size: 34px; font-weight: 900; letter-spacing: -1.4px; line-height: 1; font-variant-numeric: tabular-nums; }
.hero-sub { font-size: 11px; color: #6b7280; margin-top: 6px; }
.hero-sub strong { color: #111827; font-weight: 700; }

table.items { margin-bottom: 20px; }
table.items th { padding: 10px 0; font-size: 10px; font-weight: 900; letter-spacing: 2px; text-transform: uppercase; color: #111827; border-top: 2px solid ${c.primary}; border-bottom: 2px solid ${c.primary}; }
table.items th.num, table.items td.num { padding-left: 10px; }
table.items td { padding: 11px 0; border-bottom: 1px solid #e5e7eb; color: #4b5563; }
table.items td.c-amount { color: #111827; font-weight: 800; }
table.items th.c-index, table.items td.c-index { padding-right: 0; }
table.items td.c-index { font-size: 13px; font-weight: 900; color: ${ink(c.accent)}; font-variant-numeric: tabular-nums; }
table.items tbody tr:last-child td { border-bottom: 2px solid ${c.primary}; }

.totals-wrap { display: flex; justify-content: flex-end; margin-bottom: 26px; }
.totals { width: 78mm; }
.totals .tr { color: #6b7280; }
.totals .tr .num { color: #111827; font-weight: 500; }
.totals .tr-discount, .totals .tr-discount .num { color: #dc2626; }
.totals .tr-total { background: ${c.primary}; color: ${onPrimary}; padding: 11px 14px; margin-top: 8px; font-size: 14px; font-weight: 900; text-transform: uppercase; letter-spacing: 1px; }
.totals .tr-total .num { color: ${onPrimaryAccent}; font-size: 17px; }
.totals .tr-paid, .totals .tr-paid .num { color: #15803d; }
.totals .tr-balance { background: ${c.primary}; color: ${onPrimary}; padding: 11px 14px; margin-top: 8px; font-size: 14px; font-weight: 900; text-transform: uppercase; letter-spacing: 1px; }
.totals .tr-balance .num { color: ${onPrimaryAccent}; font-size: 17px; }
/* When a balance row follows, the total steps back so only one row is the hero. */
.totals .tr-total:has(~ .tr-balance) { background: transparent; color: #111827; padding: 10px 0 6px; border-top: 2px solid ${c.primary}; font-size: 13px; }
.totals .tr-total:has(~ .tr-balance) .num { color: #111827; font-size: 14px; }

.payment { border-top: 2px solid ${c.primary}; padding-top: 18px; margin-bottom: 20px; }
.payment .section-title { color: #111827; margin-bottom: 14px; }
.pay-method { font-size: 11px; }
.pay-method-title { color: #111827; font-weight: 800; }
.kv .k { color: #6b7280; }
.upi .qr { border: 2px solid ${c.primary}; border-radius: 0; padding: 3px; }
.notes { margin-bottom: 14px; padding-left: 12px; border-left: 4px solid ${c.accent}; }
.notes + .notes { border-left-color: #d1d5db; }
.notes .section-title { color: #111827; margin-bottom: 4px; }
.notes-text { color: #374151; }
.footer { margin-top: 26px; padding-top: 12px; border-top: 1px solid #e5e7eb; display: flex; justify-content: space-between; font-size: 10.5px; color: #9ca3af; }
`

  const { label: heroLabel, amount: heroAmount } = amountDue(ctx)
  const heroSub = ctx.secondaryDate.value
    ? `${ctx.isQuote ? "Valid until" : "Due by"} <strong>${formatDate(ctx.secondaryDate.value, "long")}</strong>`
    : !ctx.isQuote
      ? `Due <strong>on receipt</strong>`
      : ctx.items.length > 0
      ? `${ctx.items.length} ${ctx.items.length === 1 ? "item" : "items"}`
      : ""

  const body = `<div class="band">
  <div class="band-inner">
    <div>
      ${ctx.logo ? `<img class="logo" src="${ctx.logo}" alt="Logo"${logoStyle(ctx)}>` : ""}
      <div class="company-name">${ctx.company.name}</div>
      ${partyLines(ctx.company)}
    </div>
    <div>
      <div class="title">${ctx.label}<span class="dot">.</span></div>
      <div class="meta">${metaRows(ctx, "short", { numberLabel: "No." })}</div>
      ${ctx.statusBadge ? `<div style="text-align:right;margin-top:8px">${ctx.statusBadge}</div>` : ""}
    </div>
  </div>
</div>
<div class="accent"></div>
<div class="wrap">
  <section class="bill-row avoid-break">
    <div>
      <div class="section-title">Bill To</div>
      <div class="client-name">${ctx.client.name}</div>
      ${partyLines(ctx.client)}
    </div>
    <div class="hero">
      <div class="section-title">${heroLabel}</div>
      <div class="hero-amount">${ctx.money(heroAmount)}</div>
      ${heroSub ? `<div class="hero-sub">${heroSub}</div>` : ""}
    </div>
  </section>

  ${itemsTable(ctx, { index: true, labels: { index: "#" } })}

  <div class="totals-wrap"><div class="totals">${totalsRows(ctx)}</div></div>

  ${paymentBlock(ctx)}
  ${notesBlock(ctx)}

  <footer class="footer"><span>Thank you for your business!</span><span class="mono">${ctx.number}</span></footer>
</div>`

  return shell({ title: `${ctx.label} ${ctx.number}`, css, body })
}

// ---------------------------------------------------------------------------
// Shared by the Pro templates below
// ---------------------------------------------------------------------------

/** The headline figure: the balance once anything is paid or credited, otherwise the total. */
function amountDue(ctx: Ctx): { label: string; amount: number } {
  const settled = ctx.totals.amountPaid > 0 || ctx.totals.credited > 0
  return {
    label: ctx.isQuote ? "Quoted Total" : settled ? "Balance Due" : "Amount Due",
    amount: settled ? ctx.totals.balanceDue : ctx.totals.total,
  }
}

/** Up to two initials from the (already escaped) company name; entities like &amp; are skipped. */
function initials(escapedName: string): string {
  const letters = escapedName
    .split(/\s+/)
    .map((word) => /^[\p{L}\p{N}]/u.exec(word)?.[0] ?? "")
    .filter(Boolean)
  return (letters.length > 1 ? letters[0] + letters[letters.length - 1] : letters[0] ?? "").toUpperCase()
}

// ---------------------------------------------------------------------------
// Studio (editorial serif, hairline rules)
// ---------------------------------------------------------------------------

function studioTemplate(ctx: Ctx): string {
  const c = ctx.colors
  const primary = ink(c.primary)
  const accent = ink(c.accent)
  const due = amountDue(ctx)
  const dueDate = secondaryDateText(ctx, "long")
  const css = `
body { color: #292524; background: #ffffff; }
.wrap { padding: 2mm 18mm 0; }
.eyebrow, .label, .section-title, table.items th { font-size: 9.5px; font-weight: 600; letter-spacing: 2px; text-transform: uppercase; color: #78716c; }
.top { display: flex; justify-content: space-between; align-items: center; gap: 20px; margin-bottom: 12mm; }
.logo { display: block; max-height: ${ctx.logoPx(40)}; max-width: ${ctx.logoPx(150)}; object-fit: contain; }
.brand { font-family: ${SERIF}; font-size: 17px; font-weight: 600; letter-spacing: -0.2px; color: ${primary}; }

.hero { display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; padding-bottom: 8mm; margin-bottom: 8mm; border-bottom: 1px solid ${primary}; }
.title { font-family: ${SERIF}; font-size: 70px; font-weight: 400; line-height: 0.85; letter-spacing: -3px; color: ${primary}; }
.title .dot { color: ${c.accent}; }
.badge-row { margin-top: 12px; }
.hero-due { text-align: right; }
.due-amount { font-family: ${SERIF}; font-size: 32px; font-weight: 500; line-height: 1.1; letter-spacing: -0.8px; color: ${primary}; margin-top: 6px; font-variant-numeric: lining-nums tabular-nums; }
.due-date { font-size: 11px; color: #78716c; margin-top: 4px; }
.due-date strong { color: ${accent}; font-weight: 600; }

.info { display: grid; grid-template-columns: 1fr 1fr 0.85fr; gap: 26px; margin-bottom: 10mm; }
.label { padding-bottom: 6px; margin-bottom: 8px; border-bottom: 1px solid #e7e5e4; }
.party-name { font-family: ${SERIF}; font-size: 15px; font-weight: 600; color: ${primary}; margin-bottom: 3px; }
.party-line { font-size: 10.5px; color: #57534e; }
.party-gst { color: #292524; font-weight: 500; margin-top: 3px; }
.info .meta-row { justify-content: space-between; font-size: 10.5px; line-height: 1.85; }
.meta-k { color: #78716c; opacity: 1; }
.meta-v { color: #292524; font-weight: 500; }
.meta-secondary .meta-v { color: ${accent}; }

table.items { margin-bottom: 8mm; }
table.items th { padding: 0 0 8px; border-bottom: 1px solid ${primary}; }
table.items th.num, table.items td.num { padding-left: 10px; }
table.items td { padding: 12px 0; border-bottom: 1px solid #e7e5e4; color: #57534e; }
table.items td.c-index { font-family: ${SERIF}; font-style: italic; font-size: 13px; color: ${accent}; }
table.items .item-name { color: #1c1917; }
table.items td.c-amount { color: #1c1917; font-weight: 600; }

.summary { display: grid; grid-template-columns: 1fr 74mm; gap: 28px; align-items: start; margin-bottom: 10mm; }
.section-title { margin-bottom: 6px; }
.words-text { font-family: ${SERIF}; font-style: italic; font-size: 13px; color: #44403c; }
.totals .tr { font-size: 11px; color: #78716c; padding: 4px 0; }
.totals .tr .num { color: #292524; }
.totals .tr-discount .num { color: #b91c1c; }
.totals .tr-total { border-top: 1px solid ${primary}; margin-top: 8px; padding-top: 12px; font-family: ${SERIF}; font-size: 23px; font-weight: 500; letter-spacing: -0.4px; color: ${primary}; }
.totals .tr-total .num { color: ${primary}; }
.totals .tr-paid, .totals .tr-paid .num { color: #15803d; }
.totals .tr-balance { padding-top: 8px; font-size: 13px; font-weight: 600; color: ${accent}; }
.totals .tr-balance .num { color: ${accent}; }

.payment { border-top: 1px solid #e7e5e4; padding-top: 6mm; margin-bottom: 8mm; }
.payment .section-title { margin-bottom: 10px; }
.pay-method-title { font-family: ${SERIF}; font-size: 13px; font-weight: 600; color: ${primary}; }
.kv .k { color: #78716c; opacity: 1; }
.notes { margin-bottom: 6mm; }
.notes-text { color: #57534e; font-size: 10.5px; }
.footer { display: flex; justify-content: space-between; align-items: baseline; gap: 20px; margin-top: 10mm; padding-top: 10px; border-top: 1px solid ${primary}; }
.thanks { font-family: ${SERIF}; font-style: italic; font-size: 16px; color: ${primary}; }
.footer .eyebrow { font-size: 9px; color: #a8a29e; }
`

  const body = `<div class="wrap">
  <header class="top">
    <div>${ctx.logo ? `<img class="logo" src="${ctx.logo}" alt="Logo"${logoStyle(ctx)}>` : `<div class="brand">${ctx.company.name}</div>`}</div>
    <div class="eyebrow">${ctx.label} &nbsp;·&nbsp; ${ctx.number}</div>
  </header>

  <section class="hero">
    <div>
      <div class="title">${ctx.label}<span class="dot">.</span></div>
      ${ctx.statusBadge ? `<div class="badge-row">${ctx.statusBadge}</div>` : ""}
    </div>
    <div class="hero-due">
      <div class="eyebrow">${due.label}</div>
      <div class="due-amount">${ctx.money(due.amount)}</div>
      ${dueDate ? `<div class="due-date">${ctx.secondaryDate.label} <strong>${dueDate}</strong></div>` : ""}
    </div>
  </section>

  <section class="info avoid-break">
    <div>
      <div class="label">Billed to</div>
      <div class="party-name">${ctx.client.name}</div>
      ${partyLines(ctx.client)}
    </div>
    <div>
      <div class="label">From</div>
      <div class="party-name">${ctx.company.name}</div>
      ${partyLines(ctx.company)}
    </div>
    <div>
      <div class="label">Details</div>
      ${metaRows(ctx, "short", { numberLabel: "Number" })}
    </div>
  </section>

  ${itemsTable(ctx, { index: true, labels: { index: "No.", item: "Description" } })}

  <section class="summary avoid-break">
    <div>
      <div class="section-title">Amount in words</div>
      <div class="words-text">${amountInWords(ctx.totals.total, ctx.currency)}</div>
    </div>
    <div class="totals">${totalsRows(ctx)}</div>
  </section>

  ${paymentBlock(ctx)}
  ${notesBlock(ctx)}

  <footer class="footer avoid-break"><span class="thanks">Thank you for your business.</span><span class="eyebrow">${ctx.company.name}</span></footer>
</div>`

  return shell({ title: `${ctx.label} ${ctx.number}`, css, body, fontUrl: SERIF_FONT_URL })
}

// ---------------------------------------------------------------------------
// Ledger (monospace, every field in a ruled grid)
// ---------------------------------------------------------------------------

function ledgerTemplate(ctx: Ctx): string {
  const c = ctx.colors
  const onPrimary = contrastText(c.primary)
  const onPrimaryMuted = mixColors(onPrimary, c.primary, 0.4)
  const rule = tint(c.primary, 0.82)
  const headTint = tint(c.primary, 0.93)
  const dueTint = tint(c.accent, 0.86)
  const accent = ink(c.accent)
  const due = amountDue(ctx)
  const dueDate = secondaryDateText(ctx, "short")
  const css = `
body { color: #111827; background: #ffffff; }
.wrap { padding: 0 14mm; }
.mono, .lbl, .val, .num, .section-title, .pay-method-title, .footer, table.items th { font-family: ${MONO}; }
.grid { border: 1.5px solid ${c.primary}; }
.row { display: grid; border-bottom: 1px solid ${rule}; }
.row:last-child { border-bottom: 0; }
.cell { padding: 10px 12px; border-right: 1px solid ${rule}; min-width: 0; }
.cell:last-child { border-right: 0; }
.lbl { font-size: 8.5px; letter-spacing: 1.2px; text-transform: uppercase; color: #6b7280; margin-bottom: 4px; }
.val { font-size: 11.5px; font-weight: 500; overflow-wrap: anywhere; }

.head { grid-template-columns: 1fr 70mm; }
.brand { display: flex; align-items: center; gap: 12px; }
.logo { display: block; max-height: ${ctx.logoPx(40)}; max-width: ${ctx.logoPx(130)}; object-fit: contain; }
.company-name { font-size: 15px; font-weight: 700; letter-spacing: -0.2px; }
.doc { background: ${c.primary}; color: ${onPrimary}; }
.doc .lbl { color: ${onPrimaryMuted}; }
.title { font-family: ${MONO}; font-size: 25px; font-weight: 600; letter-spacing: -0.5px; text-transform: uppercase; line-height: 1.1; }
.doc-no { font-family: ${MONO}; font-size: 12px; color: ${accentOn(c.primary, c.accent)}; margin-top: 3px; }
.doc .status-badge { margin-top: 8px; }

.facts { grid-template-columns: 1fr 1fr 0.7fr 1.3fr; }
.due { background: ${dueTint}; }
.due .lbl { color: ${shade(accent, 0.2)}; }
.due .val { font-size: 16px; font-weight: 600; color: ${shade(accent, 0.25)}; }
.parties { grid-template-columns: 1fr 1fr; }
.party-name { font-size: 12.5px; font-weight: 700; margin-bottom: 2px; }
.party-line { font-size: 10.5px; color: #4b5563; }
.party-gst { font-family: ${MONO}; font-size: 10px; color: #111827; margin-top: 4px; }

table.items { margin-top: 6mm; border: 1.5px solid ${c.primary}; }
table.items th { padding: 8px 10px; font-size: 9px; font-weight: 600; letter-spacing: 1px; text-transform: uppercase; color: #111827; background: ${headTint}; border-bottom: 1px solid ${c.primary}; border-right: 1px solid ${rule}; }
table.items td { padding: 9px 10px; border-bottom: 1px solid ${rule}; border-right: 1px solid ${rule}; color: #374151; }
table.items th:last-child, table.items td:last-child { border-right: 0; }
table.items td.num { font-size: 10.5px; }
table.items td.c-index { font-family: ${MONO}; font-size: 10px; color: #9ca3af; }
table.items td.c-amount { color: #111827; font-weight: 600; }

.summary { display: grid; grid-template-columns: 1fr 80mm; gap: 6mm; align-items: start; margin-top: 6mm; }
.section-title { font-size: 9px; letter-spacing: 1.2px; text-transform: uppercase; color: #6b7280; margin-bottom: 6px; }
.section-title::before { content: "// "; color: ${accent}; }
.words { border: 1px dashed #9ca3af; padding: 10px 12px; }
.words-text { font-size: 11px; color: #374151; }
.totals { border: 1.5px solid ${c.primary}; }
.totals .tr { padding: 7px 12px; border-bottom: 1px solid ${rule}; font-family: ${MONO}; font-size: 10.5px; color: #4b5563; }
.totals .tr:last-child { border-bottom: 0; }
.totals .tr .num { color: #111827; }
.totals .tr-discount, .totals .tr-discount .num { color: #b91c1c; }
.totals .tr-paid, .totals .tr-paid .num { color: #15803d; }
.totals .tr-total { background: ${c.primary}; color: ${onPrimary}; font-size: 12.5px; font-weight: 600; }
.totals .tr-total .num { color: ${accentOn(c.primary, c.accent)}; }
.totals .tr-total:has(~ .tr-balance) { background: ${headTint}; color: #111827; }
.totals .tr-total:has(~ .tr-balance) .num { color: #111827; }
.totals .tr-balance { background: ${dueTint}; color: ${shade(accent, 0.25)}; font-size: 12.5px; font-weight: 600; }
.totals .tr-balance .num { color: ${shade(accent, 0.25)}; }

.payment { margin-top: 6mm; border: 1.5px solid ${c.primary}; padding: 12px; }
.pay-method-title { font-size: 10px; font-weight: 600; letter-spacing: 0.6px; text-transform: uppercase; }
.kv .k { color: #6b7280; opacity: 1; }
.upi .qr { border: 1px solid ${c.primary}; border-radius: 0; }
.notes { margin-top: 5mm; }
.notes-text { color: #374151; }
.footer { display: flex; justify-content: space-between; gap: 16px; margin-top: 8mm; padding-top: 8px; border-top: 1px dashed #d1d5db; font-size: 9.5px; color: #9ca3af; }
`

  const body = `<div class="wrap">
  <section class="grid avoid-break">
    <div class="row head">
      <div class="cell brand">
        ${ctx.logo ? `<img class="logo" src="${ctx.logo}" alt="Logo"${logoStyle(ctx)}>` : ""}
        <div>
          <div class="company-name">${ctx.company.name}</div>
          ${ctx.company.email ? `<div class="party-line">${ctx.company.email}</div>` : ""}
        </div>
      </div>
      <div class="cell doc">
        <div class="lbl">Document</div>
        <div class="title">${ctx.label}</div>
        <div class="doc-no">${ctx.number}</div>
        ${ctx.statusBadge}
      </div>
    </div>
    <div class="row facts">
      <div class="cell"><div class="lbl">Issued</div><div class="val">${ctx.issueDate("short")}</div></div>
      <div class="cell"><div class="lbl">${ctx.secondaryDate.label}</div><div class="val">${dueDate || "—"}</div></div>
      <div class="cell"><div class="lbl">Currency</div><div class="val">${esc(ctx.currency)}</div></div>
      <div class="cell due"><div class="lbl">${due.label}</div><div class="val">${ctx.money(due.amount)}</div></div>
    </div>
    <div class="row parties">
      <div class="cell">
        <div class="lbl">Bill to</div>
        <div class="party-name">${ctx.client.name}</div>
        ${partyLines(ctx.client)}
      </div>
      <div class="cell">
        <div class="lbl">From</div>
        <div class="party-name">${ctx.company.name}</div>
        ${partyLines({ ...ctx.company, email: "" })}
      </div>
    </div>
  </section>

  ${itemsTable(ctx, { index: true, labels: { item: "Description", qty: "Qty", rate: "Unit" } })}

  <section class="summary avoid-break">
    <div class="words">
      <div class="section-title">Amount in words</div>
      <div class="words-text">${amountInWords(ctx.totals.total, ctx.currency)}</div>
    </div>
    <div class="totals">${totalsRows(ctx)}</div>
  </section>

  ${paymentBlock(ctx, { title: "Payment" })}
  ${notesBlock(ctx)}

  <footer class="footer"><span>${ctx.number} · ${ctx.company.name}</span><span>Thank you for your business</span></footer>
</div>`

  return shell({ title: `${ctx.label} ${ctx.number}`, css, body, fontUrl: MONO_FONT_URL })
}

// ---------------------------------------------------------------------------
// Aurora (gradient hero card, rounded panels)
// ---------------------------------------------------------------------------

function auroraTemplate(ctx: Ctx): string {
  const c = ctx.colors
  // Text on the gradient must read at both ends, so it is white only when both colours are dark.
  const onHero = contrastText(c.primary) === "#ffffff" && contrastText(c.accent) === "#ffffff" ? "#ffffff" : "#111827"
  const heroGlass = onHero === "#ffffff" ? "rgba(255,255,255,0.16)" : "rgba(17,24,39,0.07)"
  const heroLine = onHero === "#ffffff" ? "rgba(255,255,255,0.32)" : "rgba(17,24,39,0.16)"
  const gradient = `linear-gradient(125deg, ${c.primary} 0%, ${c.accent} 100%)`
  const soft = tint(c.primary, 0.95)
  const line = tint(c.primary, 0.85)
  const primary = ink(c.primary)
  const due = amountDue(ctx)
  const dueDate = secondaryDateText(ctx, "long")
  const css = `
body { color: #0f172a; background: #ffffff; }
.wrap { padding: 0 14mm; }
.hero { position: relative; overflow: hidden; border-radius: 18px; background: ${gradient}; color: ${onHero}; padding: 9mm 10mm 8mm; margin-bottom: 6mm; }
.hero::before { content: ""; position: absolute; right: -28mm; top: -34mm; width: 92mm; height: 92mm; border-radius: 50%; background: ${heroGlass}; }
.hero::after { content: ""; position: absolute; right: 22mm; bottom: -40mm; width: 60mm; height: 60mm; border-radius: 50%; border: 1px solid ${heroLine}; }
.hero > * { position: relative; z-index: 1; }
.hero-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; }
.logo { display: block; max-height: ${ctx.logoPx(40)}; max-width: ${ctx.logoPx(140)}; object-fit: contain; margin-bottom: 8px; }
.company-name { font-size: 14px; font-weight: 700; }
.pill { display: inline-block; font-size: 10px; font-weight: 600; letter-spacing: 1.2px; text-transform: uppercase; padding: 5px 12px; border-radius: 999px; background: ${heroGlass}; border: 1px solid ${heroLine}; white-space: nowrap; }
.hero-bottom { display: flex; justify-content: space-between; align-items: flex-end; gap: 20px; margin-top: 13mm; }
.title { font-size: 42px; font-weight: 800; letter-spacing: -1.6px; line-height: 1; }
.number { font-size: 12px; opacity: 0.85; margin-top: 6px; font-variant-numeric: tabular-nums; }
.hero-due { text-align: right; }
.due-label { font-size: 10px; font-weight: 600; letter-spacing: 1.4px; text-transform: uppercase; opacity: 0.85; }
.due-amount { font-size: 31px; font-weight: 800; letter-spacing: -1px; line-height: 1.1; font-variant-numeric: tabular-nums; }
.due-date { font-size: 11px; opacity: 0.85; margin-top: 4px; }

.cards { display: grid; grid-template-columns: 1fr 1fr 0.9fr; gap: 4mm; margin-bottom: 6mm; }
.card { background: ${soft}; border: 1px solid ${line}; border-radius: 14px; padding: 12px 14px; }
.card-label, .section-title { font-size: 9.5px; font-weight: 700; letter-spacing: 1.4px; text-transform: uppercase; color: ${primary}; margin-bottom: 6px; }
.party-name { font-size: 13px; font-weight: 700; margin-bottom: 2px; }
.party-line { font-size: 10.5px; color: #475569; }
.party-gst { color: #0f172a; font-weight: 500; margin-top: 3px; }
.card .meta-row { justify-content: space-between; font-size: 10.5px; line-height: 1.85; }
.meta-k { color: #64748b; opacity: 1; }
.meta-v { color: #0f172a; }
.meta-secondary .meta-v { color: ${ink(c.accent)}; }

table.items { border-collapse: separate; border-spacing: 0; margin-bottom: 6mm; }
table.items th { padding: 10px; font-size: 9.5px; font-weight: 700; letter-spacing: 1.2px; text-transform: uppercase; color: ${primary}; background: ${tint(c.primary, 0.91)}; }
table.items th:first-child { border-radius: 10px 0 0 10px; }
table.items th:last-child { border-radius: 0 10px 10px 0; }
table.items td { padding: 11px 10px; border-bottom: 1px solid #eef2f7; color: #475569; }
table.items td.c-amount { color: #0f172a; font-weight: 700; }

.summary { display: grid; grid-template-columns: 1fr 76mm; gap: 6mm; align-items: start; margin-bottom: 6mm; }
.words { padding: 4px 2px; }
.words-text { font-size: 11px; color: #475569; }
.totals { border: 1px solid ${line}; border-radius: 14px; padding: 10px 14px; overflow: hidden; }
.totals .tr { font-size: 11px; color: #64748b; }
.totals .tr .num { color: #0f172a; font-weight: 500; }
.totals .tr-discount, .totals .tr-discount .num { color: #dc2626; }
.totals .tr-paid, .totals .tr-paid .num { color: #15803d; }
.totals .tr-total, .totals .tr-balance { margin: 8px -14px -10px; padding: 12px 14px; background: ${gradient}; color: ${onHero}; font-size: 14px; font-weight: 800; }
.totals .tr-total .num, .totals .tr-balance .num { color: ${onHero}; font-weight: 800; }
.totals .tr-total:has(~ .tr-balance) { margin: 6px 0 0; padding: 8px 0 5px; background: none; color: #0f172a; border-top: 1px solid ${line}; font-size: 12px; }
.totals .tr-total:has(~ .tr-balance) .num { color: #0f172a; }

.payment { background: ${soft}; border: 1px solid ${line}; border-radius: 14px; padding: 12px 14px; margin-bottom: 6mm; }
.pay-method-title { font-weight: 700; color: #0f172a; }
.kv .k { color: #64748b; opacity: 1; }
.upi .qr { border-radius: 8px; border: 1px solid ${line}; }
.notes { margin-bottom: 5mm; }
.notes-text { color: #475569; }
.footer { display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-top: 8mm; padding-top: 10px; border-top: 1px solid #eef2f7; font-size: 10.5px; color: #94a3b8; }
.footer .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: ${gradient}; margin-right: 6px; vertical-align: middle; }
`

  const body = `<div class="wrap">
  <section class="hero avoid-break">
    <div class="hero-top">
      <div>
        ${ctx.logo ? `<img class="logo" src="${ctx.logo}" alt="Logo"${logoStyle(ctx)}>` : ""}
        <div class="company-name">${ctx.company.name}</div>
      </div>
      <div style="text-align:right">
        <span class="pill">${ctx.issueDate("short")}</span>
        ${ctx.statusBadge ? `<div style="margin-top:8px">${ctx.statusBadge}</div>` : ""}
      </div>
    </div>
    <div class="hero-bottom">
      <div>
        <div class="title">${ctx.label}</div>
        <div class="number">${ctx.number}</div>
      </div>
      <div class="hero-due">
        <div class="due-label">${due.label}</div>
        <div class="due-amount">${ctx.money(due.amount)}</div>
        ${dueDate ? `<div class="due-date">${ctx.secondaryDate.label}: ${dueDate}</div>` : ""}
      </div>
    </div>
  </section>

  <section class="cards avoid-break">
    <div class="card">
      <div class="card-label">Billed to</div>
      <div class="party-name">${ctx.client.name}</div>
      ${partyLines(ctx.client)}
    </div>
    <div class="card">
      <div class="card-label">From</div>
      <div class="party-name">${ctx.company.name}</div>
      ${partyLines(ctx.company)}
    </div>
    <div class="card">
      <div class="card-label">Details</div>
      ${metaRows(ctx, "short", { numberLabel: "Number" })}
    </div>
  </section>

  ${itemsTable(ctx)}

  <section class="summary avoid-break">
    <div class="words">
      <div class="section-title">Amount in words</div>
      <div class="words-text">${amountInWords(ctx.totals.total, ctx.currency)}</div>
    </div>
    <div class="totals">${totalsRows(ctx)}</div>
  </section>

  ${paymentBlock(ctx)}
  ${notesBlock(ctx)}

  <footer class="footer"><span><span class="dot"></span>Thank you for your business!</span><span>${ctx.company.name}</span></footer>
</div>`

  return shell({ title: `${ctx.label} ${ctx.number}`, css, body })
}

// ---------------------------------------------------------------------------
// Monogram (framed page, centred masthead, initials badge)
// ---------------------------------------------------------------------------

function monogramTemplate(ctx: Ctx): string {
  const c = ctx.colors
  const primary = ink(c.primary)
  const accent = ink(c.accent)
  const onPrimary = contrastText(c.primary)
  const due = amountDue(ctx)
  const dueDate = secondaryDateText(ctx, "short")
  const badge = initials(ctx.company.name)
  const css = `
body { color: #1f2937; background: #ffffff; }
.page-top, .page-bottom { height: 17mm; }
.frame { position: fixed; top: 7mm; left: 7mm; right: 7mm; height: 283mm; border: 1px solid ${c.accent}; pointer-events: none; }
.frame::after { content: ""; position: absolute; top: 1.4mm; right: 1.4mm; bottom: 1.4mm; left: 1.4mm; border: 0.5px solid ${tint(c.accent, 0.45)}; }
@media screen { .frame.screen-span { bottom: 7mm !important; } }
.wrap { padding: 0 20mm; }

.masthead { text-align: center; }
.seal { position: relative; width: 19mm; height: 19mm; margin: 0 auto 10px; border-radius: 50%; border: 1px solid ${c.accent}; display: flex; align-items: center; justify-content: center; font-family: ${SERIF}; font-size: 23px; letter-spacing: 1px; color: ${primary}; }
.seal::after { content: ""; position: absolute; top: 1.2mm; right: 1.2mm; bottom: 1.2mm; left: 1.2mm; border-radius: 50%; border: 0.5px solid ${c.accent}; }
.logo { display: block; max-height: ${ctx.logoPx(54)}; max-width: ${ctx.logoPx(170)}; object-fit: contain; margin: 0 auto 10px; }
.company-name { font-size: 13px; font-weight: 600; letter-spacing: 3.5px; text-transform: uppercase; color: ${primary}; margin-bottom: 4px; }
.masthead .party-line { font-size: 10px; color: #6b7280; line-height: 1.55; }
.masthead .party-gst { color: #374151; margin-top: 2px; }

.ornament { display: flex; align-items: center; gap: 14px; margin: 7mm 0 6mm; }
.ornament::before, .ornament::after { content: ""; flex: 1; height: 1px; background: ${c.accent}; }
.title { font-family: ${SERIF}; font-size: 25px; font-weight: 400; letter-spacing: 9px; text-transform: uppercase; color: ${primary}; padding-left: 9px; }
.ornament .status-badge { margin-left: -4px; }

.facts { display: grid; grid-template-columns: repeat(3, 1fr); text-align: center; padding-bottom: 5mm; margin-bottom: 7mm; border-bottom: 1px solid #ece7dd; }
.fact + .fact { border-left: 1px solid #ece7dd; }
.label, .section-title, table.items th { font-size: 9px; font-weight: 600; letter-spacing: 2px; text-transform: uppercase; color: ${accent}; }
.fact-v { font-family: ${SERIF}; font-size: 13.5px; color: #111827; margin-top: 3px; }

.bill { display: flex; justify-content: space-between; align-items: stretch; gap: 8mm; margin-bottom: 8mm; }
.client-name { font-family: ${SERIF}; font-size: 18px; color: #111827; margin: 4px 0 3px; }
.party-line { font-size: 10.5px; color: #6b7280; }
.party-gst { color: #374151; margin-top: 3px; }
.due-box { min-width: 60mm; display: flex; flex-direction: column; justify-content: center; text-align: center; padding: 12px 18px; border: 1px solid ${c.accent}; background: ${tint(c.accent, 0.93)}; }
.due-amount { font-family: ${SERIF}; font-size: 25px; color: ${primary}; margin-top: 4px; font-variant-numeric: lining-nums tabular-nums; }

table.items { margin-bottom: 7mm; }
table.items th { padding: 9px 8px; border-top: 1px solid ${c.accent}; border-bottom: 1px solid ${c.accent}; }
table.items td { padding: 11px 8px; border-bottom: 1px solid #f0ece4; color: #4b5563; }
table.items th:first-child, table.items td:first-child { padding-left: 0; }
table.items th:last-child, table.items td:last-child { padding-right: 0; }
table.items .item-name { color: #111827; }
table.items td.c-amount { color: #111827; font-weight: 600; }

.summary { display: grid; grid-template-columns: 1fr 72mm; gap: 26px; align-items: start; margin-bottom: 8mm; }
.section-title { margin-bottom: 6px; }
.words-text { font-family: ${SERIF}; font-style: italic; font-size: 12.5px; color: #4b5563; }
.totals .tr { font-size: 11px; color: #6b7280; }
.totals .tr .num { color: #1f2937; }
.totals .tr-discount .num { color: #b91c1c; }
.totals .tr-paid, .totals .tr-paid .num { color: #15803d; }
.totals .tr-total { margin-top: 8px; padding: 10px 0; border-top: 1px solid ${c.accent}; border-bottom: 1px solid ${c.accent}; font-family: ${SERIF}; font-size: 18px; font-weight: 400; color: ${primary}; }
.totals .tr-total .num { color: ${primary}; }
.totals .tr-total:has(~ .tr-balance) { border-bottom: 0; }
.totals .tr-balance { margin-top: 6px; padding: 9px 12px; background: ${c.primary}; color: ${onPrimary}; font-weight: 600; }
.totals .tr-balance .num { color: ${onPrimary}; }

.payment { border-top: 1px solid #ece7dd; padding-top: 6mm; margin-bottom: 6mm; }
.payment .section-title { text-align: center; margin-bottom: 12px; }
.pay-method-title { font-family: ${SERIF}; font-size: 13px; font-weight: 500; color: ${primary}; }
.kv .k { color: #6b7280; opacity: 1; }
.notes { margin-bottom: 5mm; }
.notes-text { color: #4b5563; }
.footer { text-align: center; margin-top: 9mm; }
.thanks { font-family: ${SERIF}; font-style: italic; font-size: 15px; color: ${primary}; }
.footer .label { margin-top: 4px; color: #9ca3af; }
`

  const fixed = `<div class="frame screen-span" aria-hidden="true"></div>`

  const body = `<div class="wrap">
  <header class="masthead avoid-break">
    ${ctx.logo ? `<img class="logo" src="${ctx.logo}" alt="Logo"${logoStyle(ctx)}>` : badge ? `<div class="seal">${badge}</div>` : ""}
    <div class="company-name">${ctx.company.name}</div>
    ${partyLines(ctx.company)}
  </header>

  <div class="ornament"><span class="title">${ctx.label}</span>${ctx.statusBadge}</div>

  <section class="facts">
    <div class="fact"><div class="label">Number</div><div class="fact-v">${ctx.number}</div></div>
    <div class="fact"><div class="label">Date</div><div class="fact-v">${ctx.issueDate("short")}</div></div>
    <div class="fact"><div class="label">${ctx.secondaryDate.label}</div><div class="fact-v">${dueDate || "—"}</div></div>
  </section>

  <section class="bill avoid-break">
    <div>
      <div class="label">Billed to</div>
      <div class="client-name">${ctx.client.name}</div>
      ${partyLines(ctx.client)}
    </div>
    <div class="due-box">
      <div class="label">${due.label}</div>
      <div class="due-amount">${ctx.money(due.amount)}</div>
    </div>
  </section>

  ${itemsTable(ctx, { labels: { item: "Description" } })}

  <section class="summary avoid-break">
    <div>
      <div class="section-title">Amount in words</div>
      <div class="words-text">${amountInWords(ctx.totals.total, ctx.currency)}</div>
    </div>
    <div class="totals">${totalsRows(ctx)}</div>
  </section>

  ${paymentBlock(ctx)}
  ${notesBlock(ctx)}

  <footer class="footer avoid-break"><div class="thanks">With thanks for your business</div><div class="label">${ctx.company.name}</div></footer>
</div>`

  return shell({ title: `${ctx.label} ${ctx.number}`, css, body, fixed, fontUrl: SERIF_FONT_URL })
}

// ---------------------------------------------------------------------------
// Amount in words (used by the tax and executive templates)
// ---------------------------------------------------------------------------

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
]
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"]

function belowThousand(n: number): string {
  const parts: string[] = []
  if (n >= 100) {
    parts.push(`${ONES[Math.floor(n / 100)]} Hundred`)
    n %= 100
  }
  if (n >= 20) {
    parts.push(ONES[n % 10] ? `${TENS[Math.floor(n / 10)]}-${ONES[n % 10]}` : TENS[Math.floor(n / 10)])
  } else if (n > 0) {
    parts.push(ONES[n])
  }
  return parts.join(" ")
}

function integerToWords(n: number, indian: boolean): string {
  if (n === 0) return "Zero"
  const scales: [number, string][] = indian
    ? [
        [1e7, "Crore"],
        [1e5, "Lakh"],
        [1e3, "Thousand"],
      ]
    : [
        [1e12, "Trillion"],
        [1e9, "Billion"],
        [1e6, "Million"],
        [1e3, "Thousand"],
      ]
  const parts: string[] = []
  let rest = n
  for (const [value, name] of scales) {
    if (rest >= value) {
      const count = Math.floor(rest / value)
      parts.push(`${indian && count >= 1000 ? integerToWords(count, indian) : belowThousand(count)} ${name}`)
      rest %= value
    }
  }
  if (rest > 0) parts.push(belowThousand(rest))
  return parts.join(" ")
}

const CURRENCY_WORDS: Record<string, { major: string; minor: string }> = {
  INR: { major: "Rupees", minor: "Paise" },
  USD: { major: "Dollars", minor: "Cents" },
  EUR: { major: "Euros", minor: "Cents" },
  GBP: { major: "Pounds", minor: "Pence" },
  CAD: { major: "Canadian Dollars", minor: "Cents" },
  AUD: { major: "Australian Dollars", minor: "Cents" },
  JPY: { major: "Yen", minor: "Sen" },
  CNY: { major: "Yuan", minor: "Fen" },
  CHF: { major: "Swiss Francs", minor: "Rappen" },
  SGD: { major: "Singapore Dollars", minor: "Cents" },
  AED: { major: "Dirhams", minor: "Fils" },
  SAR: { major: "Riyals", minor: "Halalas" },
  MXN: { major: "Pesos", minor: "Centavos" },
  BRL: { major: "Reais", minor: "Centavos" },
  ZAR: { major: "Rand", minor: "Cents" },
}

export function amountInWords(amount: number, currency: string): string {
  if (!Number.isFinite(amount)) return ""
  // The result goes into HTML unescaped: an unknown currency code is user data
  const words = CURRENCY_WORDS[currency] ?? { major: esc(currency), minor: "Cents" }
  const abs = Math.abs(amount)
  const major = Math.floor(abs)
  const minor = Math.round((abs - major) * 100)
  const indian = currency === "INR"
  let text = `${integerToWords(major, indian)} ${words.major}`
  if (minor > 0) text += ` and ${integerToWords(minor, indian)} ${words.minor}`
  return `${amount < 0 ? "Minus " : ""}${text} Only`
}
