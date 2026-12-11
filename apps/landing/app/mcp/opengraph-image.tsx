import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og"

export const alt = "Connect Claude or ChatGPT to Infinity Invoices."
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function OpengraphImage() {
  return ogImage({ eyebrow: "Works with AI", title: "Connect Claude or ChatGPT to your invoices" })
}
