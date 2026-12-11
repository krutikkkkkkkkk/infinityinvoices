"use client"

import React from "react"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { HugeiconsIcon } from "@hugeicons/react"
import { Loading01Icon } from "@hugeicons/core-free-icons"
import { updateProfile } from "@/app/dashboard/settings/actions"
import { authClient } from "@/lib/auth/client"
import { getPasswordResetRedirectUrl } from "@/lib/site-url"
import { useRouter } from "next/navigation"
import type { Currency, Profile } from "@/lib/types"
import { CURRENCIES } from "@/lib/types"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { LogoUpload } from "./logo-upload"
import { DEFAULT_INVOICE_PREFIX, MAX_PREFIX_LENGTH, MAX_START_NUMBER, formatDocumentNumber } from "@/lib/document-number"

interface SettingsFormProps {
  profile: Profile | null
  /** The signed-in account's email, where password reset links are sent. */
  accountEmail: string
}

export function SettingsForm({ profile, accountEmail }: SettingsFormProps) {
  const [isPending, startTransition] = useTransition()
  const router = useRouter()
  const [formData, setFormData] = useState({
    company_name: profile?.company_name || "",
    company_address: profile?.company_address || "",
    gst_id: profile?.gst_id || "",
    email: profile?.email || "",
    phone: profile?.phone || "",
    logo_url: profile?.logo_url || "",
    upi_id: profile?.upi_id || "",
    paypal_email: profile?.paypal_email || "",
    bank_name: profile?.bank_name || "",
    bank_account_name: profile?.bank_account_name || "",
    bank_account_number: profile?.bank_account_number || "",
    bank_routing_number: profile?.bank_routing_number || "",
    bank_swift_code: profile?.bank_swift_code || "",
    financial_year_start: String(profile?.financial_year_start || 4),
    default_currency: profile?.default_currency || "INR",
    invoice_prefix: profile?.invoice_prefix ?? DEFAULT_INVOICE_PREFIX,
    invoice_start_number: String(profile?.invoice_start_number || 1),
  })
  const startNumber = Number(formData.invoice_start_number)
  const numberPreview =
    Number.isInteger(startNumber) && startNumber >= 1
      ? formatDocumentNumber(formData.invoice_prefix.trim(), startNumber)
      : null
  const [resetMessage, setResetMessage] = useState<{ type: "success" | "error"; text: string } | null>(null)
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setMessage(null)
    startTransition(async () => {
      const { error } = await updateProfile(formData)

      if (error) {
        setMessage({ type: "error", text: error })
      } else {
        setMessage({ type: "success", text: "Settings saved successfully!" })
        router.refresh()
      }
    })
  }

  return (
    <form onSubmit={handleSubmit}>
      <Card>
        <CardHeader>
          <CardTitle>Business Profile</CardTitle>
          <CardDescription>
            This information will appear on your invoices and quotations.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="company_name">Company Name</Label>
              <Input
                id="company_name"
                value={formData.company_name}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, company_name: e.target.value }))
                }
                placeholder="Your Company Name"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="gst_id">GST/Tax ID</Label>
              <Input
                id="gst_id"
                value={formData.gst_id}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, gst_id: e.target.value }))
                }
                placeholder="GST Number"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Business Email</Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, email: e.target.value }))
                }
                placeholder="contact@yourcompany.com"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Phone Number</Label>
              <Input
                id="phone"
                value={formData.phone}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, phone: e.target.value }))
                }
                placeholder="+91 98765 43210"
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="company_address">Business Address</Label>
              <Textarea
                id="company_address"
                value={formData.company_address}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, company_address: e.target.value }))
                }
                placeholder="Street, City, State, ZIP"
                rows={3}
              />
            </div>
            <div className="sm:col-span-2">
              <LogoUpload
                currentLogoUrl={formData.logo_url}
                onUploadComplete={(url) =>
                  setFormData((prev) => ({ ...prev, logo_url: url }))
                }
              />
            </div>
          </div>

          {/* Payment Information Section */}
          <div className="pt-6 border-t">
            <h3 className="text-lg font-medium mb-4">Default Payment Information</h3>
            <p className="text-sm text-muted-foreground mb-4">
              These details will be auto-filled when creating new invoices.
            </p>
            
            {/* UPI */}
            <div className="space-y-4 mb-6">
              <h4 className="text-sm font-medium">UPI</h4>
              <div className="space-y-2">
                <Label htmlFor="upi_id">UPI ID</Label>
                <Input
                  id="upi_id"
                  value={formData.upi_id}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, upi_id: e.target.value }))
                  }
                  placeholder="yourname@upi"
                />
              </div>
            </div>

            {/* PayPal */}
            <div className="space-y-4 mb-6">
              <h4 className="text-sm font-medium">PayPal</h4>
              <div className="space-y-2">
                <Label htmlFor="paypal_email">PayPal Email</Label>
                <Input
                  id="paypal_email"
                  type="email"
                  value={formData.paypal_email}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, paypal_email: e.target.value }))
                  }
                  placeholder="your@email.com"
                />
              </div>
            </div>

            {/* Bank Details */}
            <div className="space-y-4">
              <h4 className="text-sm font-medium">Bank Transfer</h4>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="bank_name">Bank Name</Label>
                  <Input
                    id="bank_name"
                    value={formData.bank_name}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, bank_name: e.target.value }))
                    }
                    placeholder="e.g., HDFC Bank"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="bank_account_name">Account Holder Name</Label>
                  <Input
                    id="bank_account_name"
                    value={formData.bank_account_name}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, bank_account_name: e.target.value }))
                    }
                    placeholder="Account holder name"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="bank_account_number">Account Number</Label>
                  <Input
                    id="bank_account_number"
                    value={formData.bank_account_number}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, bank_account_number: e.target.value }))
                    }
                    placeholder="Account number"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="bank_routing_number">Routing/IFSC Code</Label>
                  <Input
                    id="bank_routing_number"
                    value={formData.bank_routing_number}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, bank_routing_number: e.target.value }))
                    }
                    placeholder="e.g., HDFC0001234"
                  />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="bank_swift_code">SWIFT/BIC Code (International)</Label>
                  <Input
                    id="bank_swift_code"
                    value={formData.bank_swift_code}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, bank_swift_code: e.target.value }))
                    }
                    placeholder="e.g., HDFCINBB"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Financial & Currency Settings */}
          <div className="space-y-4 pt-4 border-t">
            <h4 className="text-sm font-medium">Financial Settings</h4>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="financial_year_start">Financial Year Start Month</Label>
                <Select value={formData.financial_year_start} onValueChange={(value) => setFormData((prev) => ({ ...prev, financial_year_start: value }))}>
                  <SelectTrigger id="financial_year_start">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">January</SelectItem>
                    <SelectItem value="2">February</SelectItem>
                    <SelectItem value="3">March</SelectItem>
                    <SelectItem value="4">April</SelectItem>
                    <SelectItem value="5">May</SelectItem>
                    <SelectItem value="6">June</SelectItem>
                    <SelectItem value="7">July</SelectItem>
                    <SelectItem value="8">August</SelectItem>
                    <SelectItem value="9">September</SelectItem>
                    <SelectItem value="10">October</SelectItem>
                    <SelectItem value="11">November</SelectItem>
                    <SelectItem value="12">December</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Used to calculate financial year for reporting</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="default_currency">Default Currency</Label>
                <Select value={formData.default_currency} onValueChange={(value) => setFormData((prev) => ({ ...prev, default_currency: value as Currency }))}>
                  <SelectTrigger id="default_currency">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((currency) => (
                      <SelectItem key={currency.value} value={currency.value}>
                        <span className="flex items-center gap-2">
                          <span>{currency.symbol}</span>
                          <span className="font-medium">{currency.value}</span>
                          <span className="text-muted-foreground text-sm">({currency.label})</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Auto-filled when creating new invoices</p>
              </div>
            </div>
          </div>

          {/* Invoice Numbering */}
          <div className="space-y-4 pt-4 border-t">
            <div className="space-y-1">
              <h4 className="text-sm font-medium">Invoice Numbering</h4>
              <p className="text-xs text-muted-foreground">
                Moving from another tool or starting a new financial year? Choose your own prefix and the number to start from.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="invoice_prefix">Invoice Prefix</Label>
                <Input
                  id="invoice_prefix"
                  value={formData.invoice_prefix}
                  maxLength={MAX_PREFIX_LENGTH}
                  onChange={(e) => setFormData((prev) => ({ ...prev, invoice_prefix: e.target.value }))}
                  placeholder="INV"
                />
                <p className="text-xs text-muted-foreground">Letters, numbers and - / _ . (e.g. INV, 2026-27/). Leave empty for plain numbers.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="invoice_start_number">Start From Number</Label>
                <Input
                  id="invoice_start_number"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_START_NUMBER}
                  step={1}
                  value={formData.invoice_start_number}
                  onChange={(e) => setFormData((prev) => ({ ...prev, invoice_start_number: e.target.value }))}
                  placeholder="1"
                />
                <p className="text-xs text-muted-foreground">
                  If you already have higher numbers with this prefix, new invoices carry on after the highest one so numbers never repeat.
                </p>
              </div>
            </div>
            {numberPreview && (
              <p className="text-sm text-muted-foreground">
                Invoice numbers will look like <span className="font-medium text-foreground tabular-nums">{numberPreview}</span>
              </p>
            )}
          </div>

          {message && (
            <p
              className={`text-sm ${
                message.type === "success" ? "text-green-600" : "text-destructive"
              }`}
            >
              {message.text}
            </p>
          )}

          <div className="flex justify-end">
            <Button type="submit" disabled={isPending}>
              {isPending && <HugeiconsIcon icon={Loading01Icon} size={16} className="mr-2 animate-spin" />}
              Save Changes
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Reset Password Card */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Security</CardTitle>
          <CardDescription>
            Manage your account security settings.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Reset Password</Label>
            <p className="text-sm text-muted-foreground">
              We will send a password reset link to your email address.
            </p>
          </div>
          
          {resetMessage && (
            <p
              className={`text-sm ${
                resetMessage.type === "success" ? "text-green-600" : "text-destructive"
              }`}
            >
              {resetMessage.text}
            </p>
          )}

          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={() => {
              setResetMessage(null)
              startTransition(async () => {
                if (!accountEmail) {
                  setResetMessage({ type: "error", text: "No email found for this account" })
                  return
                }

                try {
                  const { error } = await authClient.requestPasswordReset({
                    email: accountEmail,
                    redirectTo: getPasswordResetRedirectUrl(),
                  })
                  if (error) throw new Error(error.message || "Couldn't send the reset link")
                  setResetMessage({ type: "success", text: "Password reset link sent to your email!" })
                } catch (err) {
                  setResetMessage({ type: "error", text: err instanceof Error ? err.message : "Couldn't send the reset link" })
                }
              })
            }}
          >
            {isPending && <HugeiconsIcon icon={Loading01Icon} size={16} className="mr-2 animate-spin" />}
            Send Reset Link
          </Button>
        </CardContent>
      </Card>
    </form>
  )
}
