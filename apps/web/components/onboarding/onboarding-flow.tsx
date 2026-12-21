"use client"

import Link from "next/link"
import { useEffect, useRef, useState, useTransition } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowLeft01Icon, ArrowRight01Icon, CheckmarkCircle02Icon, Loading01Icon } from "@hugeicons/core-free-icons"
import { CreditCard, Landmark, Smartphone } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { completeOnboarding } from "@/app/onboarding/actions"
import { CURRENCIES, type Currency } from "@/lib/types"
import {
  EMAIL_PATTERN,
  ONBOARDING_MAX_LENGTH,
  UPI_PATTERN,
  bankCodeLabel,
  defaultPaymentMethod,
  guessCurrency,
  type OnboardingPaymentMethod,
} from "@/lib/onboarding"
import { cn } from "@/lib/utils"

type Step = "business" | "payment" | "done"

interface FormState {
  company_name: string
  default_currency: Currency
  email: string
  company_address: string
  upi_id: string
  paypal_email: string
  bank_name: string
  bank_account_name: string
  bank_account_number: string
  bank_routing_number: string
}

interface OnboardingFlowProps {
  firstName: string | null
  accountEmail: string
  initial: Omit<FormState, "company_name" | "default_currency">
}

const PAYMENT_OPTIONS: { value: OnboardingPaymentMethod; label: string; icon: typeof Landmark }[] = [
  { value: "upi", label: "UPI", icon: Smartphone },
  { value: "bank", label: "Bank transfer", icon: Landmark },
  { value: "paypal", label: "PayPal", icon: CreditCard },
]

export function OnboardingFlow({ firstName, accountEmail, initial }: OnboardingFlowProps) {
  const [step, setStep] = useState<Step>("business")
  const [form, setForm] = useState<FormState>({ ...initial, company_name: "", default_currency: "INR" })
  const [method, setMethod] = useState<OnboardingPaymentMethod>("upi")
  // Did the user add payment details, or skip them? Decides what the preview and success screen say.
  const [savedMethod, setSavedMethod] = useState<OnboardingPaymentMethod | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [today, setToday] = useState<Date | null>(null)
  const currencyTouched = useRef(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const isFirstRender = useRef(true)

  // Browser-only guesses, made after hydration so the server and client render the same markup
  useEffect(() => {
    setToday(new Date())
    if (currencyTouched.current) return
    const currency = guessCurrency(Intl.DateTimeFormat().resolvedOptions().timeZone)
    setForm((prev) => ({ ...prev, default_currency: currency }))
    setMethod(defaultPaymentMethod(currency))
  }, [])

  // Move focus to the new step's heading so keyboard and screen reader users follow along
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    headingRef.current?.focus()
  }, [step])

  const update = (key: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }))
    if (error) setError(null)
  }

  const setCurrency = (value: string) => {
    currencyTouched.current = true
    const currency = value as Currency
    setForm((prev) => ({ ...prev, default_currency: currency }))
    // Follow the currency's usual method until the user has filled anything in
    const anyPaymentDetail = form.upi_id || form.paypal_email || form.bank_name || form.bank_account_number
    if (!anyPaymentDetail) setMethod(defaultPaymentMethod(currency))
  }

  const submitBusiness = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.company_name.trim()) return setError("Add your business name — it goes at the top of every invoice.")
    if (form.email.trim() && !EMAIL_PATTERN.test(form.email.trim())) return setError("That business email doesn't look right.")
    setError(null)
    setStep("payment")
  }

  const finish = (paymentMethod: OnboardingPaymentMethod | null) => {
    if (paymentMethod === "upi" && !UPI_PATTERN.test(form.upi_id.trim())) {
      return setError("Enter your UPI ID, like yourname@okbank.")
    }
    if (paymentMethod === "paypal" && !EMAIL_PATTERN.test(form.paypal_email.trim())) {
      return setError("Enter the email address of your PayPal account.")
    }
    if (paymentMethod === "bank" && (!form.bank_name.trim() || !form.bank_account_number.trim())) {
      return setError("Add your bank's name and your account number.")
    }
    setError(null)
    startTransition(async () => {
      const result = await completeOnboarding({ ...form, payment_method: paymentMethod })
      if (result.error) {
        setError(result.error)
        return
      }
      setSavedMethod(paymentMethod)
      setStep("done")
    })
  }

  const previewMethod = step === "done" ? savedMethod : step === "payment" ? method : null

  return (
    <div className="grid min-h-svh w-full lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="flex min-h-svh flex-col px-5 py-5 sm:px-10 sm:py-8">
        <header className="flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <img src="/brand-logo.svg" alt="" className="size-8 rounded-lg" />
            <span className="text-base font-bold">InfinityInvoice</span>
          </Link>
          {step !== "done" && (
            <Link
              href="/dashboard"
              className="text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              Skip for now
            </Link>
          )}
        </header>

        <main className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-md">
            {step !== "done" && <StepIndicator current={step === "business" ? 1 : 2} />}

            {step === "business" && (
              <form onSubmit={submitBusiness} noValidate className="animate-in fade-in slide-in-from-bottom-2 duration-300">
                <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold tracking-tight text-balance outline-none sm:text-3xl">
                  {firstName ? `Welcome, ${firstName}! ` : "Welcome! "}
                  Let&apos;s set up your business
                </h1>
                <p className="mt-2 text-sm text-pretty text-muted-foreground">
                  These details go on every invoice you send. It takes under a minute, and you can change any of it later in
                  Settings.
                </p>

                <div className="mt-8 grid gap-5">
                  <div className="grid gap-2">
                    <Label htmlFor="company_name">Business name</Label>
                    <Input
                      id="company_name"
                      autoFocus
                      autoComplete="organization"
                      placeholder="Acme Studio, or your own name"
                      maxLength={ONBOARDING_MAX_LENGTH}
                      value={form.company_name}
                      onChange={update("company_name")}
                      aria-invalid={error && !form.company_name.trim() ? true : undefined}
                    />
                  </div>

                  <div className="grid gap-2">
                    <Label htmlFor="default_currency">Currency you bill in</Label>
                    <Select value={form.default_currency} onValueChange={setCurrency}>
                      <SelectTrigger id="default_currency" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CURRENCIES.map((c) => (
                          <SelectItem key={c.value} value={c.value}>
                            <span className="w-10 font-medium tabular-nums">{c.value}</span>
                            <span className="text-muted-foreground">{c.label}</span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">You can still bill other currencies on any invoice.</p>
                  </div>

                  <div className="grid gap-2">
                    <Label htmlFor="email">Business email</Label>
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      maxLength={ONBOARDING_MAX_LENGTH}
                      placeholder={accountEmail}
                      value={form.email}
                      onChange={update("email")}
                    />
                    <p className="text-xs text-muted-foreground">Shown on invoices so clients know where to reply.</p>
                  </div>

                  <div className="grid gap-2">
                    <Label htmlFor="company_address">
                      Business address <span className="font-normal text-muted-foreground">(optional)</span>
                    </Label>
                    <Textarea
                      id="company_address"
                      autoComplete="street-address"
                      rows={2}
                      maxLength={ONBOARDING_MAX_LENGTH}
                      placeholder="Street, city, postcode"
                      value={form.company_address}
                      onChange={update("company_address")}
                    />
                  </div>
                </div>

                <FormError message={error} />

                <Button type="submit" size="lg" className="mt-8 w-full">
                  Continue
                  <HugeiconsIcon icon={ArrowRight01Icon} size={16} data-icon="inline-end" />
                </Button>
              </form>
            )}

            {step === "payment" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  finish(method)
                }}
                noValidate
                className="animate-in fade-in slide-in-from-bottom-2 duration-300"
              >
                <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold tracking-tight text-balance outline-none sm:text-3xl">
                  How do clients pay you?
                </h1>
                <p className="mt-2 text-sm text-pretty text-muted-foreground">
                  We print these on your invoices so clients can pay straight away. Add one now; you can add more in
                  Settings.
                </p>

                <div role="radiogroup" aria-label="Payment method" className="mt-8 grid grid-cols-3 gap-2">
                  {PAYMENT_OPTIONS.map((option) => {
                    const selected = method === option.value
                    const Icon = option.icon
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => {
                          setMethod(option.value)
                          setError(null)
                        }}
                        className={cn(
                          "flex flex-col items-center gap-2 rounded-lg border px-2 py-3.5 text-sm font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                          selected
                            ? "border-foreground bg-muted text-foreground"
                            : "border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                        )}
                      >
                        <Icon className="size-5" aria-hidden />
                        {option.label}
                      </button>
                    )
                  })}
                </div>

                <div key={method} className="mt-6 grid gap-5 animate-in fade-in duration-200">
                  {method === "upi" && (
                    <div className="grid gap-2">
                      <Label htmlFor="upi_id">UPI ID</Label>
                      <Input
                        id="upi_id"
                        autoFocus
                        autoCapitalize="none"
                        spellCheck={false}
                        maxLength={ONBOARDING_MAX_LENGTH}
                        placeholder="yourname@okbank"
                        value={form.upi_id}
                        onChange={update("upi_id")}
                      />
                      <p className="text-xs text-muted-foreground">Invoices get a QR code clients can scan to pay.</p>
                    </div>
                  )}

                  {method === "paypal" && (
                    <div className="grid gap-2">
                      <Label htmlFor="paypal_email">PayPal email</Label>
                      <Input
                        id="paypal_email"
                        type="email"
                        autoFocus
                        autoComplete="email"
                        maxLength={ONBOARDING_MAX_LENGTH}
                        placeholder="you@example.com"
                        value={form.paypal_email}
                        onChange={update("paypal_email")}
                      />
                    </div>
                  )}

                  {method === "bank" && (
                    <>
                      <div className="grid gap-2">
                        <Label htmlFor="bank_account_name">Account holder name</Label>
                        <Input
                          id="bank_account_name"
                          autoFocus
                          autoComplete="name"
                          maxLength={ONBOARDING_MAX_LENGTH}
                          placeholder={form.company_name || "Name on the account"}
                          value={form.bank_account_name}
                          onChange={update("bank_account_name")}
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="bank_name">Bank name</Label>
                        <Input
                          id="bank_name"
                          maxLength={ONBOARDING_MAX_LENGTH}
                          value={form.bank_name}
                          onChange={update("bank_name")}
                        />
                      </div>
                      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                        <div className="grid gap-2">
                          <Label htmlFor="bank_account_number">Account number</Label>
                          <Input
                            id="bank_account_number"
                            inputMode="numeric"
                            autoComplete="off"
                            maxLength={ONBOARDING_MAX_LENGTH}
                            value={form.bank_account_number}
                            onChange={update("bank_account_number")}
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label htmlFor="bank_routing_number">{bankCodeLabel(form.default_currency)}</Label>
                          <Input
                            id="bank_routing_number"
                            autoCapitalize="characters"
                            autoComplete="off"
                            maxLength={ONBOARDING_MAX_LENGTH}
                            value={form.bank_routing_number}
                            onChange={update("bank_routing_number")}
                          />
                        </div>
                      </div>
                    </>
                  )}
                </div>

                <FormError message={error} />

                <div className="mt-8 flex flex-col gap-3">
                  <Button type="submit" size="lg" className="w-full" disabled={isPending}>
                    {isPending && <HugeiconsIcon icon={Loading01Icon} size={16} className="animate-spin" data-icon="inline-start" />}
                    {isPending ? "Saving…" : "Finish setup"}
                  </Button>
                  <div className="flex items-center justify-between gap-3">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isPending}
                      onClick={() => {
                        setError(null)
                        setStep("business")
                      }}
                    >
                      <HugeiconsIcon icon={ArrowLeft01Icon} size={16} data-icon="inline-start" />
                      Back
                    </Button>
                    <Button type="button" variant="ghost" size="sm" disabled={isPending} onClick={() => finish(null)}>
                      I&apos;ll add this later
                    </Button>
                  </div>
                </div>
              </form>
            )}

            {step === "done" && (
              <div className="animate-in fade-in zoom-in-95 duration-300">
                <span className="grid size-12 place-items-center rounded-full bg-foreground text-background">
                  <HugeiconsIcon icon={CheckmarkCircle02Icon} size={24} />
                </span>
                <h1 ref={headingRef} tabIndex={-1} className="mt-6 text-2xl font-semibold tracking-tight text-balance outline-none sm:text-3xl">
                  You&apos;re ready to send your first invoice
                </h1>
                <p className="mt-2 text-sm text-pretty text-muted-foreground">
                  {savedMethod
                    ? `${form.company_name.trim()} is set up, payment details included. Add a client and an item, and your invoice is ready to download or send.`
                    : `${form.company_name.trim()} is set up. Add how clients pay you in Settings whenever you're ready.`}
                </p>

                <div className="mt-8 lg:hidden">
                  <InvoicePreview form={form} method={savedMethod} today={today} />
                </div>

                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <Button asChild size="lg" className="sm:flex-1">
                    <Link href="/dashboard/documents/new?type=invoice">
                      Create your first invoice
                      <HugeiconsIcon icon={ArrowRight01Icon} size={16} data-icon="inline-end" />
                    </Link>
                  </Button>
                  <Button asChild size="lg" variant="outline" className="sm:flex-1">
                    <Link href="/dashboard">Go to dashboard</Link>
                  </Button>
                </div>
              </div>
            )}
          </div>
        </main>

        <p className="text-center text-xs text-muted-foreground">
          Signed in as {accountEmail}
        </p>
      </div>

      <aside className="relative hidden overflow-hidden border-l bg-muted/40 lg:flex lg:flex-col lg:items-center lg:justify-center lg:p-12">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-size-[20px_20px] mask-[radial-gradient(ellipse_at_center,black_40%,transparent_75%)]"
        />
        <div className="relative w-full max-w-110">
          <p className="mb-4 flex items-center gap-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-foreground/40 motion-reduce:hidden" />
              <span className="relative inline-flex size-2 rounded-full bg-foreground" />
            </span>
            Your invoice, live
          </p>
          <InvoicePreview form={form} method={previewMethod} today={today} />
        </div>
      </aside>
    </div>
  )
}

function StepIndicator({ current }: { current: 1 | 2 }) {
  return (
    <div className="mb-8">
      <p className="mb-2 text-xs font-medium text-muted-foreground">Step {current} of 2</p>
      <div className="grid grid-cols-2 gap-1.5" aria-hidden>
        {[1, 2].map((n) => (
          <span key={n} className="h-1 overflow-hidden rounded-full bg-muted">
            <span
              className={cn(
                "block h-full rounded-full bg-foreground transition-[width] duration-500 ease-out",
                n <= current ? "w-full" : "w-0",
              )}
            />
          </span>
        ))}
      </div>
    </div>
  )
}

function FormError({ message }: { message: string | null }) {
  return (
    <p role="alert" aria-live="polite" className={cn("text-sm text-destructive", message ? "mt-4" : "sr-only")}>
      {message}
    </p>
  )
}

function sampleAmount(currency: string) {
  if (currency === "INR") return 25000
  if (currency === "JPY") return 150000
  return 1200
}

function formatMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency }).format(amount)
  } catch {
    return `${currency} ${amount.toLocaleString()}`
  }
}

function formatShortDate(date: Date) {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
}

/** A stand-in invoice that fills in as the user types, so they see what their clients will get. */
function InvoicePreview({
  form,
  method,
  today,
}: {
  form: FormState
  method: OnboardingPaymentMethod | null
  today: Date | null
}) {
  const amount = sampleAmount(form.default_currency)
  const dueDate = today ? new Date(today.getFullYear(), today.getMonth(), today.getDate() + 14) : null
  const name = form.company_name.trim()
  const address = form.company_address.trim()
  const email = form.email.trim()
  const accountNumber = form.bank_account_number.trim()

  let payment: { label: string; lines: string[] } | null = null
  if (method === "upi" && form.upi_id.trim()) payment = { label: "UPI", lines: [form.upi_id.trim()] }
  if (method === "paypal" && form.paypal_email.trim()) payment = { label: "PayPal", lines: [form.paypal_email.trim()] }
  if (method === "bank" && (form.bank_name.trim() || accountNumber)) {
    payment = {
      label: "Bank transfer",
      lines: [
        form.bank_account_name.trim(),
        form.bank_name.trim(),
        accountNumber ? `A/c •••• ${accountNumber.slice(-4)}` : "",
        form.bank_routing_number.trim() ? `${bankCodeLabel(form.default_currency)} ${form.bank_routing_number.trim()}` : "",
      ].filter(Boolean),
    }
  }

  return (
    <div className="rounded-xl border bg-background p-6 text-[13px] shadow-2xl shadow-black/10 ring-1 ring-black/5 sm:p-7 dark:shadow-black/40">
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0 space-y-1">
          <p className={cn("truncate text-base font-semibold", !name && "text-muted-foreground/60")}>
            {name || "Your business name"}
          </p>
          {address ? (
            <p className="line-clamp-2 whitespace-pre-line text-muted-foreground">{address}</p>
          ) : (
            <span className="block h-2 w-32 rounded-full bg-muted" />
          )}
          {email ? (
            <p className="truncate text-muted-foreground">{email}</p>
          ) : (
            <span className="block h-2 w-24 rounded-full bg-muted" />
          )}
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[11px] font-semibold tracking-[0.2em] text-muted-foreground">INVOICE</p>
          <p className="mt-1 font-medium tabular-nums">INV-0001</p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 border-y py-4">
        <div className="space-y-1.5">
          <p className="text-[11px] text-muted-foreground">Bill to</p>
          <span className="block h-2 w-24 rounded-full bg-muted" />
          <span className="block h-2 w-16 rounded-full bg-muted" />
        </div>
        <div className="space-y-1 text-right">
          <p className="text-[11px] text-muted-foreground">Due</p>
          <p className="tabular-nums">{dueDate ? formatShortDate(dueDate) : "\u00a0"}</p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="font-medium">Design &amp; development</p>
          <p className="text-muted-foreground">1 × {formatMoney(amount, form.default_currency)}</p>
        </div>
        <p className="tabular-nums">{formatMoney(amount, form.default_currency)}</p>
      </div>

      <div className="mt-4 flex items-center justify-between border-t pt-4">
        <p className="font-medium">Total due</p>
        <p className="text-lg font-semibold tabular-nums">{formatMoney(amount, form.default_currency)}</p>
      </div>

      <div className={cn("mt-5 rounded-lg p-3.5 transition-colors", payment ? "bg-muted" : "border border-dashed")}>
        <p className="text-[11px] text-muted-foreground">{payment ? `Pay by ${payment.label}` : "How to pay"}</p>
        {payment ? (
          <div className="mt-1 space-y-0.5">
            {payment.lines.map((line, i) => (
              <p key={i} className="truncate font-medium">
                {line}
              </p>
            ))}
          </div>
        ) : (
          <p className="mt-1 text-muted-foreground/70">Your payment details show here</p>
        )}
      </div>
    </div>
  )
}
