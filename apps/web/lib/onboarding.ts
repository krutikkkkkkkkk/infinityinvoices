// Onboarding helpers shared by the setup flow (client) and its server action (no server-only imports).

import type { Currency } from "@/lib/types"

export type OnboardingPaymentMethod = "upi" | "bank" | "paypal"

export const ONBOARDING_MAX_LENGTH = 200

export const UPI_PATTERN = /^[\w.-]{2,}@[a-zA-Z][\w.-]*$/
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Time zones that map straight to a currency; whole regions are handled in guessCurrency.
const ZONE_CURRENCY: Record<string, Currency> = {
  "Asia/Kolkata": "INR",
  "Asia/Calcutta": "INR",
  "Europe/London": "GBP",
  "Europe/Zurich": "CHF",
  "Asia/Tokyo": "JPY",
  "Asia/Shanghai": "CNY",
  "Asia/Singapore": "SGD",
  "Asia/Dubai": "AED",
  "Asia/Riyadh": "SAR",
  "Africa/Johannesburg": "ZAR",
  "America/Sao_Paulo": "BRL",
  "America/Mexico_City": "MXN",
  "America/Monterrey": "MXN",
  "America/Tijuana": "MXN",
  "America/Cancun": "MXN",
  "America/Toronto": "CAD",
  "America/Vancouver": "CAD",
  "America/Edmonton": "CAD",
  "America/Winnipeg": "CAD",
  "America/Halifax": "CAD",
  "America/Regina": "CAD",
  "America/St_Johns": "CAD",
}

/** A best guess at the visitor's currency from their browser's time zone; they can change it. */
export function guessCurrency(timeZone: string | undefined): Currency {
  if (!timeZone) return "INR"
  if (ZONE_CURRENCY[timeZone]) return ZONE_CURRENCY[timeZone]
  if (timeZone.startsWith("Australia/")) return "AUD"
  if (timeZone.startsWith("Europe/")) return "EUR"
  if (timeZone.startsWith("America/") || timeZone.startsWith("US/")) return "USD"
  return "INR"
}

/**
 * The month a business's financial year usually starts in for a currency's main country
 * (April in India, the UK and Japan; July in Australia; March in South Africa; January elsewhere).
 * Only used as the starting value: it changes in Settings.
 */
export function financialYearStartFor(currency: string): number {
  switch (currency) {
    case "INR":
    case "GBP":
    case "JPY":
      return 4
    case "AUD":
      return 7
    case "ZAR":
      return 3
    default:
      return 1
  }
}

/** What the bank's branch code is called where the currency is used. */
export function bankCodeLabel(currency: string) {
  switch (currency) {
    case "INR":
      return "IFSC code"
    case "GBP":
      return "Sort code"
    case "AUD":
      return "BSB"
    case "USD":
      return "Routing number"
    default:
      return "Routing / sort code"
  }
}

/** The default payment method to offer: UPI is the norm in India, a bank transfer elsewhere. */
export function defaultPaymentMethod(currency: string): OnboardingPaymentMethod {
  return currency === "INR" ? "upi" : "bank"
}

/** Set when the user hides the dashboard's getting started checklist. */
export const GETTING_STARTED_COOKIE = "ii_getting_started_dismissed"
