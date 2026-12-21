import { redirect } from "next/navigation"
import { ensureProfile, requireUserOrRedirect } from "@/lib/auth/server"
import { getProfile } from "@/lib/dashboard/overview"
import { OnboardingFlow } from "@/components/onboarding/onboarding-flow"

export const metadata = { title: "Set up your business · Infinity Invoices" }

/** First-run setup: new accounts land here from sign-up before seeing the dashboard. */
export default async function OnboardingPage() {
  const user = await requireUserOrRedirect()
  await ensureProfile(user)
  const profile = await getProfile(user.id)

  // Set up already (here or in Settings): nothing to walk through
  if (profile?.company_name) redirect("/dashboard")

  // Neon Auth fills the name with the email's local part when the form had none; don't greet "jane.doe42"
  const emailLocalPart = user.email.split("@")[0]
  const firstName = user.name && user.name !== emailLocalPart ? user.name.trim().split(/\s+/)[0] : null

  return (
    <OnboardingFlow
      firstName={firstName}
      accountEmail={user.email}
      initial={{
        email: profile?.email || user.email,
        company_address: profile?.company_address || "",
        upi_id: profile?.upi_id || "",
        paypal_email: profile?.paypal_email || "",
        bank_name: profile?.bank_name || "",
        bank_account_name: profile?.bank_account_name || "",
        bank_account_number: profile?.bank_account_number || "",
        bank_routing_number: profile?.bank_routing_number || "",
      }}
    />
  )
}
