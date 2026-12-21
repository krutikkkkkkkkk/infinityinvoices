"use server"

import { revalidatePath } from "next/cache"
import { db, profiles } from "@infinity/db"
import { requireUser } from "@/lib/auth/server"
import { CURRENCIES } from "@/lib/types"
import {
  EMAIL_PATTERN,
  ONBOARDING_MAX_LENGTH,
  UPI_PATTERN,
  financialYearStartFor,
  type OnboardingPaymentMethod,
} from "@/lib/onboarding"

export interface OnboardingInput {
  company_name: string
  default_currency: string
  email: string
  company_address: string
  /** null when the user chose to add payment details later. */
  payment_method: OnboardingPaymentMethod | null
  upi_id: string
  paypal_email: string
  bank_name: string
  bank_account_name: string
  bank_account_number: string
  bank_routing_number: string
}

const clean = (value: unknown) => (typeof value === "string" ? value.trim() : "")

/**
 * Saves what the first-run setup asks for. Only the fields the setup collects are written, so it
 * never clears anything the user saved in Settings, and the payment fields only when they gave one.
 */
export async function completeOnboarding(input: OnboardingInput): Promise<{ error?: string }> {
  const user = await requireUser()

  const fields = {
    company_name: clean(input.company_name),
    default_currency: clean(input.default_currency),
    email: clean(input.email),
    company_address: clean(input.company_address),
    upi_id: clean(input.upi_id),
    paypal_email: clean(input.paypal_email),
    bank_name: clean(input.bank_name),
    bank_account_name: clean(input.bank_account_name),
    bank_account_number: clean(input.bank_account_number),
    bank_routing_number: clean(input.bank_routing_number),
  }

  if (Object.values(fields).some((value) => value.length > ONBOARDING_MAX_LENGTH)) {
    return { error: `Keep each answer under ${ONBOARDING_MAX_LENGTH} characters` }
  }
  if (!fields.company_name) return { error: "Add your business name" }
  if (!CURRENCIES.some((c) => c.value === fields.default_currency)) return { error: "Choose a valid currency" }
  if (fields.email && !EMAIL_PATTERN.test(fields.email)) return { error: "Enter a valid business email" }

  const values: Partial<typeof profiles.$inferInsert> = {
    company_name: fields.company_name,
    default_currency: fields.default_currency,
    financial_year_start: financialYearStartFor(fields.default_currency),
    email: fields.email || null,
    company_address: fields.company_address || null,
  }

  switch (input.payment_method) {
    case "upi":
      if (!UPI_PATTERN.test(fields.upi_id)) return { error: "Enter a valid UPI ID, like name@bank" }
      values.upi_id = fields.upi_id
      break
    case "paypal":
      if (!EMAIL_PATTERN.test(fields.paypal_email)) return { error: "Enter the email address of your PayPal account" }
      values.paypal_email = fields.paypal_email
      break
    case "bank":
      if (!fields.bank_name || !fields.bank_account_number) {
        return { error: "Add your bank's name and your account number" }
      }
      values.bank_name = fields.bank_name
      values.bank_account_name = fields.bank_account_name || null
      values.bank_account_number = fields.bank_account_number
      values.bank_routing_number = fields.bank_routing_number || null
      break
    case null:
      break
    default:
      return { error: "Choose a valid payment method" }
  }

  await db
    .insert(profiles)
    .values({ id: user.id, ...values })
    .onConflictDoUpdate({ target: profiles.id, set: values })

  revalidatePath("/dashboard", "layout")
  return {}
}
