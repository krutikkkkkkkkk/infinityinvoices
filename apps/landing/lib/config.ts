// Public URL of this marketing site, used for canonical and social share links. Override with NEXT_PUBLIC_LANDING_URL.
export const SITE_URL = (process.env.NEXT_PUBLIC_LANDING_URL ?? "https://infinityinvoices.com").replace(/\/$/, "")

// URL of the invoicing app (apps/web). Override with NEXT_PUBLIC_APP_URL.
const DEFAULT_APP_URL =
  process.env.NODE_ENV === "production" ? "https://app.infinityinvoices.com" : "http://localhost:3000"

export const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? DEFAULT_APP_URL).replace(/\/$/, "")

// Shown on the legal pages. Override with NEXT_PUBLIC_SUPPORT_EMAIL.
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "support@infinityinvoices.com"

// Bump whenever the Privacy Policy or Terms change.
export const LEGAL_UPDATED = "21 October 2026"

// Public source repository, linked from the open source section.
export const GITHUB_URL = "https://github.com/infinitylinkage/infinityinvoices"
