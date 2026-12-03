import { formatMoney } from "@/lib/format"
import { getInvoiceBalance, type InvoiceBalanceInput } from "@/lib/invoice-balance"

type Props = {
  doc: InvoiceBalanceInput & { type?: string; status: string; currency: string | null }
}

/** Invoice total, plus what is still due when it has been partly paid or credited. */
export function AmountWithDue({ doc }: Props) {
  const currency = doc.currency || "INR"
  const balance = getInvoiceBalance(doc)
  const showDue = doc.type !== "quotation" && doc.status !== "cancelled" && balance.isPartial
  return (
    <>
      <span>{formatMoney(balance.total, currency)}</span>
      {showDue && (
        <span className="block text-xs font-normal text-muted-foreground">{formatMoney(balance.remaining, currency)} due</span>
      )}
    </>
  )
}
