import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowLeft01Icon, FileImportIcon } from "@hugeicons/core-free-icons"
import { requireUserOrRedirect } from "@/lib/auth/server"
import { getPlanForUser } from "@/lib/plan-server"
import { getProfile } from "@/lib/dashboard/overview"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { InvoiceImportWizard } from "@/components/dashboard/invoice-import-wizard"
import { CURRENCIES, type Currency } from "@/lib/types"

export const metadata = { title: "Import invoices · Infinity Invoices" }

export default async function ImportInvoicesPage() {
  const user = await requireUserOrRedirect()
  const [plan, profile] = await Promise.all([getPlanForUser(user.id), getProfile(user.id)])
  const defaultCurrency = (CURRENCIES.find((c) => c.value === profile?.default_currency)?.value ?? "INR") as Currency

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2 text-muted-foreground">
          <Link href="/dashboard/invoices">
            <HugeiconsIcon icon={ArrowLeft01Icon} size={16} className="mr-1" />
            Invoices
          </Link>
        </Button>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Import invoices</h1>
        <p className="text-xs text-muted-foreground sm:text-sm">
          Bring unpaid invoices over from Zoho, QuickBooks, FreshBooks, Wave, Refrens, Vyapar, Tally or a spreadsheet.
        </p>
      </div>

      {plan.invoiceImport ? (
        <InvoiceImportWizard defaultCurrency={defaultCurrency} />
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <HugeiconsIcon icon={FileImportIcon} size={40} className="text-muted-foreground/60" />
            <p className="font-medium">Importing invoices is a Pro feature</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Upgrade to Pro to import your pending invoices from another app with a CSV file. Balances, due dates and
              clients come across, so you can keep collecting without retyping anything.
            </p>
            <Button asChild>
              <Link href="/dashboard/plan">Upgrade to Pro</Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
