import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { cn } from "@infinity/ui/lib/utils"
import { FinalCta } from "@/components/landing/final-cta"
import { Eyebrow, Section } from "@/components/landing/section"
import { SiteFooter } from "@/components/landing/site-footer"
import { SiteHeader } from "@/components/landing/site-header"
import { Pill, cardInset } from "@/components/landing/ui"
import { CHANGE_LABELS, RELEASES, formatReleaseDate, type ChangeType } from "@/lib/changelog"
import { pageMetadata, shareImage } from "@/lib/seo"

const TITLE = "Changelog - What's new in Infinity Invoices"
const DESCRIPTION =
  "New features, improvements and fixes in Infinity Invoices, the free invoice maker for freelancers. Updated with every release."

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/changelog",
  image: shareImage("What's new in Infinity Invoices", "/changelog"),
})

const TONES: Record<ChangeType, "brand" | "good" | "neutral"> = {
  new: "brand",
  improved: "good",
  fixed: "neutral",
}

export default function ChangelogPage() {
  return (
    <div className="min-h-screen overflow-x-clip bg-background text-foreground">
      <SiteHeader />
      <main className="space-y-4 pt-4">
        <Section>
          <div className="max-w-2xl">
            <Eyebrow>Changelog</Eyebrow>
            <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-balance sm:text-5xl">
              What&apos;s new
            </h1>
            <p className="mt-4 text-pretty text-muted-foreground sm:text-lg">
              New features, improvements and fixes, newest first.
            </p>
          </div>

          <ol className="mt-12 space-y-10 sm:mt-16 sm:space-y-14">
            {RELEASES.map((release) => (
              <li
                key={release.id}
                id={release.id}
                className="grid scroll-mt-24 gap-3 md:grid-cols-[11rem_1fr] md:gap-10"
              >
                <div className="md:pt-6">
                  <a
                    href={`#${release.id}`}
                    className="text-sm text-muted-foreground transition-colors hover:text-foreground md:sticky md:top-24"
                  >
                    <time dateTime={release.date}>{formatReleaseDate(release.date)}</time>
                  </a>
                </div>

                <article className={cn(cardInset, "p-5 sm:p-7")}>
                  <h2 className="font-heading text-xl font-semibold tracking-tight text-balance sm:text-2xl">
                    {release.title}
                  </h2>
                  {release.summary && <p className="mt-2 text-pretty text-muted-foreground">{release.summary}</p>}

                  <ul className="mt-5 space-y-4">
                    {release.changes.map((change, index) => (
                      <li key={index} className="flex flex-col gap-2 sm:flex-row sm:items-baseline sm:gap-4">
                        <Pill tone={TONES[change.type]} className="w-fit shrink-0 sm:w-[5.5rem] sm:justify-center">
                          {CHANGE_LABELS[change.type]}
                        </Pill>
                        <p className="text-sm text-pretty sm:text-[15px]">
                          {change.text}
                          {change.link && (
                            <>
                              {" "}
                              <Link
                                href={change.link.href}
                                className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                              >
                                {change.link.label}
                                <ArrowRight className="size-3.5" aria-hidden />
                              </Link>
                            </>
                          )}
                        </p>
                      </li>
                    ))}
                  </ul>
                </article>
              </li>
            ))}
          </ol>
        </Section>
        <FinalCta />
      </main>
      <SiteFooter />
    </div>
  )
}
