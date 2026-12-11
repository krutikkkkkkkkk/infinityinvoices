"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { DocumentPrintPreview } from "./document-print-preview"
import { TemplateSelector, type TemplateType } from "./template-selector"
import { DocumentStyleControls } from "./document-style-controls"
import { DocumentActions } from "./document-actions"
import type { Document, LineItem, LogoBackground, LogoSize, Profile } from "@/lib/types"
import { updateLogoBackground, updateLogoSize } from "@/app/dashboard/settings/actions"
import { useSubscription } from "@/hooks/use-subscription"
import { applyBranding, canUseTemplate } from "@/lib/plans"
import { isLogoBackground, isLogoSize, type TemplateColors } from "@/lib/generate-document-html"
import {
  DEFAULT_DOCUMENT_STYLE,
  readStoredDocumentStyle,
  writeStoredDocumentStyle,
  type DocumentStyle,
} from "@/lib/document-style"

interface DocumentDetailViewProps {
  document: Document & { line_items: LineItem[] }
  profile: Profile | null
  showActions?: boolean
}

export function DocumentDetailView({ document, profile, showActions = false }: DocumentDetailViewProps) {
  const [style, setStyleState] = useState<DocumentStyle>(DEFAULT_DOCUMENT_STYLE)
  // Logo size and background are profile settings (they apply to every document and the PDF/email/share
  // renderers read them from the profile); kept locally too so the preview updates instantly.
  const [logoSize, setLogoSizeState] = useState<LogoSize>(isLogoSize(profile?.logo_size) ? profile.logo_size : "medium")
  const [logoBackground, setLogoBackgroundState] = useState<LogoBackground>(
    isLogoBackground(profile?.logo_background) ? profile.logo_background : "original"
  )
  const { plan, isLoading: isPlanLoading } = useSubscription()

  // A remembered Pro template on a Free plan falls back to Classic, matching what the PDF route renders
  const activeTemplate: TemplateType =
    isPlanLoading || canUseTemplate(plan, style.template) ? style.template : "classic"
  // Custom colours are part of custom branding; the PDF route ignores them on Free plans too
  const canCustomize = isPlanLoading || plan.customBranding
  const activeColors: Partial<TemplateColors> | undefined = canCustomize ? style.colors[activeTemplate] : undefined

  // Remember the look the user picked so exports stay consistent across documents.
  useEffect(() => {
    const stored = readStoredDocumentStyle()
    if (stored) setStyleState(stored)
  }, [])

  const updateStyle = (next: DocumentStyle) => {
    setStyleState(next)
    writeStoredDocumentStyle(next)
  }

  const setTemplate = (template: TemplateType) => updateStyle({ ...style, template })

  const setColors = (colors: Partial<TemplateColors> | undefined) => {
    const next = { ...style.colors }
    if (colors) next[activeTemplate] = colors
    else delete next[activeTemplate]
    updateStyle({ ...style, colors: next })
  }

  const setLogoSize = async (next: LogoSize) => {
    const previous = logoSize
    setLogoSizeState(next)
    const result = await updateLogoSize(next).catch(() => ({ error: "Couldn't save the logo size" }))
    if (result.error) {
      setLogoSizeState(previous)
      toast.error(result.error)
    }
  }

  const setLogoBackground = async (next: LogoBackground) => {
    const previous = logoBackground
    setLogoBackgroundState(next)
    const result = await updateLogoBackground(next).catch(() => ({ error: "Couldn't save the logo background" }))
    if (result.error) {
      setLogoBackgroundState(previous)
      toast.error(result.error)
    }
  }

  // A preset brings its template and the colours it saved; colours for other templates are kept.
  const applyPresetStyle = (preset: DocumentStyle) =>
    updateStyle({ template: preset.template, colors: { ...style.colors, ...preset.colors } })

  // The preview is the same HTML the PDF export and email attachment use, with the
  // plan's branding rules applied, so it always matches the downloaded file.
  // Memoised so the preview and the template thumbnails don't reload their iframes on every render.
  const previewProfile = useMemo(() => {
    const withLogo = profile ? { ...profile, logo_size: logoSize, logo_background: logoBackground } : profile
    return isPlanLoading ? withLogo : applyBranding(plan, withLogo)
  }, [isPlanLoading, plan, profile, logoSize, logoBackground])

  return (
    <div className="space-y-4">
      {showActions && (
        <div className="flex justify-end">
          <DocumentActions document={document} template={activeTemplate} colors={activeColors} />
        </div>
      )}
      {/* grid-cols-1 and min-w-0 keep the column no wider than the screen. Without them the
          column grows to fit the full-size A4 page, so the preview measures 794px of room and
          never scales down. */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2 print:block">
          <DocumentPrintPreview
            document={document}
            profile={previewProfile}
            template={activeTemplate}
            colors={activeColors}
          />
        </div>
        <div className="min-w-0 space-y-4 lg:col-span-1 print:hidden">
          <TemplateSelector
            value={activeTemplate}
            onChange={setTemplate}
            documentType={document.type}
            document={document}
            profile={previewProfile}
            colors={canCustomize ? style.colors : undefined}
          />
          <DocumentStyleControls
            template={activeTemplate}
            colors={activeColors}
            onChange={setColors}
            onApplyPreset={applyPresetStyle}
            logoSize={logoSize}
            onLogoSizeChange={setLogoSize}
            logoBackground={logoBackground}
            onLogoBackgroundChange={setLogoBackground}
            hasLogo={Boolean(profile?.logo_url)}
            locked={!isPlanLoading && !plan.customBranding}
          />
        </div>
      </div>
    </div>
  )
}
