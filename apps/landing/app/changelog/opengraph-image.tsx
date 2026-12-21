import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og"
import { RELEASES, formatReleaseDate } from "@/lib/changelog"

// Built from the newest release, so the share image follows the changelog on every deploy.
const latest = RELEASES[0]

export const alt = latest
  ? `What's new in Infinity Invoices: ${latest.title} (${formatReleaseDate(latest.date)}).`
  : "What's new in Infinity Invoices."
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function OpengraphImage() {
  if (!latest) return ogImage({ eyebrow: "Changelog", title: "What's new in Infinity Invoices" })
  return ogImage({ eyebrow: `Changelog · ${formatReleaseDate(latest.date)}`, title: latest.title })
}
