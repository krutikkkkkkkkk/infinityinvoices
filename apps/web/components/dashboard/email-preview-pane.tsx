"use client"

import { useEffect, useRef, useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Attachment01Icon } from "@hugeicons/core-free-icons"
import { previewDocumentEmail } from "@/app/dashboard/documents/email-preview"
import type { DocumentEmailPreview } from "@/lib/services/send-document"
import { Skeleton } from "@/components/ui/skeleton"

type Preview = Extract<DocumentEmailPreview, { ok: true }>

/**
 * The email exactly as the client will get it, built on the server by the same code that sends it.
 * Refreshes (debounced) while the recipient or message changes.
 */
export function EmailPreviewPane({ documentId, recipientEmail, message }: {
  documentId: string
  recipientEmail: string
  message: string
}) {
  const [preview, setPreview] = useState<Preview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const latest = useRef(0)

  useEffect(() => {
    const request = ++latest.current
    setLoading(true)
    const timer = setTimeout(async () => {
      try {
        const result = await previewDocumentEmail({ documentId, recipientEmail, message })
        if (request !== latest.current) return
        if (result.ok) {
          setPreview(result)
          setError(null)
        } else {
          setError(result.error)
        }
      } catch {
        if (request === latest.current) setError("Couldn't load the preview. Check your connection and try again.")
      } finally {
        if (request === latest.current) setLoading(false)
      }
    }, 350)
    return () => clearTimeout(timer)
  }, [documentId, recipientEmail, message])

  if (error && !preview) return <p className="py-8 text-center text-sm text-destructive">{error}</p>

  if (!preview) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    )
  }

  const rows: [string, string | null][] = [
    ["From", preview.from],
    ["To", preview.to || "Add a recipient"],
    ["Cc", preview.cc],
    ["Reply-To", preview.replyTo],
  ]

  return (
    <div className={loading ? "flex flex-col gap-3 opacity-60 transition-opacity" : "flex flex-col gap-3 transition-opacity"} aria-busy={loading}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-lg border bg-muted/40 p-3 text-xs">
        {rows.filter(([, value]) => value).map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 truncate" title={value ?? undefined}>{value}</dd>
          </div>
        ))}
        <dt className="text-muted-foreground">Subject</dt>
        <dd className="min-w-0 font-medium">{preview.subject}</dd>
      </dl>
      {/* No scripts and no same-origin access: the email holds the user's and client's text */}
      <iframe
        title="Email preview"
        sandbox=""
        srcDoc={preview.html}
        className="h-[22rem] w-full rounded-lg border bg-white"
      />
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <HugeiconsIcon icon={Attachment01Icon} size={14} aria-hidden />
        {preview.attachment} is attached, using the template and colours selected now.
      </p>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
