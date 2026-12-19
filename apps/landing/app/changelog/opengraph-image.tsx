import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og"

export const alt = "What's new in Infinity Invoices."
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function OpengraphImage() {
  return ogImage({ eyebrow: "Changelog", title: "What's new in Infinity Invoices" })
}
