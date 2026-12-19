import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { ImageResponse } from "next/og"

// The share card shown when a page is posted to social media or a chat app. Each route's
// opengraph-image.tsx calls ogImage() with that page's own title, so no two pages share a card.
//
// It is the home page hero as a still: the dark stage, the freelancer photo on the right, a paid
// invoice overlapping the seam and the "Payment received" toast. Satori (next/og) can't read the
// site's CSS, so colours are hex copies of the theme tokens and the fonts are static TTFs in
// assets/og (Satori can't use woff2 or variable fonts). Change components/landing/hero.tsx and this
// together.

export const OG_SIZE = { width: 1200, height: 630 }
export const OG_CONTENT_TYPE = "image/png"

const W = OG_SIZE.width
const H = OG_SIZE.height

// Hero colours. The hero sits in a `.dark` scope, so its primary is the dark theme's
// (oklch 0.585 0.233 277 in packages/ui/src/styles/theme.css).
const STAGE = "#06060a"
const PRIMARY = "#615fff"
const LOGO_BG = "#372aac"
const EMERALD_400 = "#34d399"
const EMERALD_500 = "#10b981"

// Layout: text on the left, photo on the right, the invoice card bridging the two.
const PAD = 64
const TEXT_WIDTH = 500
const PHOTO_WIDTH = 560
const CARD_LEFT = 590
const CARD_WIDTH = 366

const FACTS = ["Free for 5 a month", "$29 once for life", "Open source"]

const LINES = [
  { item: "Website design", amount: "$1,800.00" },
  { item: "Brand refresh", amount: "$600.00" },
]
const TOTAL = "$2,400.00"

const asset = (file: string) => readFile(join(process.cwd(), "assets/og", file))

// Read once per server instance; every card uses the same files.
type Fonts = NonNullable<NonNullable<ConstructorParameters<typeof ImageResponse>[1]>["fonts"]>
let assets: Promise<{ fonts: Fonts; photo: string }> | undefined
function loadAssets() {
  assets ??= Promise.all([
    asset("InstrumentSans-SemiBold.ttf"),
    asset("DMSans-Regular.ttf"),
    asset("DMSans-Medium.ttf"),
    asset("photo.jpg"),
  ]).then(([heading, regular, medium, photo]) => ({
    fonts: [
      { name: "Instrument Sans", data: heading, weight: 600 as const, style: "normal" as const },
      { name: "DM Sans", data: regular, weight: 400 as const, style: "normal" as const },
      { name: "DM Sans", data: medium, weight: 500 as const, style: "normal" as const },
    ],
    photo: `data:image/jpeg;base64,${photo.toString("base64")}`,
  }))
  return assets
}

/** Long titles step down in size so they stay inside the text column (three lines at most). */
function titleSize(title: string) {
  if (title.length > 48) return 48
  if (title.length > 34) return 54
  return 64
}

/** The site logo (public/logo.svg) without its embedded metadata. */
function Logo({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" style={{ borderRadius: size * 0.24 }}>
      <rect width="512" height="512" fill={LOGO_BG} />
      <path
        d="M347 214.872H270.389C261.833 192.582 251.852 177.031 240.444 168.219C229.296 159.406 214.648 155 196.5 155C172.648 155 154.111 163.424 140.889 180.271C127.667 196.859 120.667 221.741 119.889 254.917H81V294.961H122.222C125.852 316.992 132.593 337.338 142.444 356L184.056 343.559C174.722 327.749 168.37 311.549 165 294.961H248.611C257.167 316.733 267.278 332.284 278.944 341.615C290.611 350.687 304.611 355.222 320.944 355.222C343.241 355.222 360.611 346.928 373.056 330.34C385.5 313.493 391.852 288.352 392.111 254.917H431V214.872H389.389C386.537 196.211 382 178.716 375.778 162.387L334.167 173.273C339.87 186.75 344.148 200.617 347 214.872ZM350.5 254.917C350.241 287.834 340.389 304.292 320.944 304.292C311.87 304.292 304.352 300.923 298.389 294.184C292.685 287.445 287.63 275.263 283.222 257.638C282.963 257.379 282.833 256.99 282.833 256.472C282.833 255.694 282.704 255.176 282.444 254.917H350.5ZM161.5 254.917C162.537 223.037 173.944 207.097 195.722 207.097C205.833 207.097 213.741 210.337 219.444 216.816C225.148 223.296 230.593 235.996 235.778 254.917H161.5Z"
        fill="white"
      />
    </svg>
  )
}

function Check({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

/** The hero's design-tool selection box around a word, with its four corner handles. */
function Selected({ children, fontSize }: { children: string; fontSize: number }) {
  const handle = { position: "absolute" as const, width: 9, height: 9, border: "1.5px solid rgba(255,255,255,0.8)", background: STAGE }
  return (
    <div style={{ display: "flex", position: "relative", padding: `0 ${Math.round(fontSize * 0.12)}px` }}>
      <div
        style={{
          display: "flex",
          position: "absolute",
          left: 0,
          right: 0,
          top: Math.round(fontSize * 0.1),
          bottom: Math.round(fontSize * 0.06),
          border: "1.5px solid rgba(255,255,255,0.45)",
          background: "rgba(255,255,255,0.06)",
        }}
      >
        <div style={{ ...handle, top: -5, left: -5 }} />
        <div style={{ ...handle, top: -5, right: -5 }} />
        <div style={{ ...handle, bottom: -5, left: -5 }} />
        <div style={{ ...handle, bottom: -5, right: -5 }} />
      </div>
      {children}
    </div>
  )
}

/**
 * The title, one flex item per word so it wraps like text. `highlight` puts the selection box
 * around that word (the home page card uses "invoice", as the hero does).
 */
function Title({ title, highlight, fontSize }: { title: string; highlight?: string; fontSize: number }) {
  const words = title.split(" ")
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        columnGap: Math.round(fontSize * 0.24),
        rowGap: Math.round(fontSize * 0.06),
        fontFamily: "Instrument Sans",
        fontWeight: 600,
        fontSize,
        lineHeight: 1.04,
        letterSpacing: -fontSize * 0.03,
        color: "#ffffff",
      }}
    >
      {words.map((word, index) =>
        highlight && word.replace(/[^\w-]/g, "") === highlight ? (
          <div key={index} style={{ display: "flex" }}>
            <Selected fontSize={fontSize}>{highlight}</Selected>
            {word.slice(word.indexOf(highlight) + highlight.length)}
          </div>
        ) : (
          <div key={index} style={{ display: "flex" }}>
            {word}
          </div>
        ),
      )}
    </div>
  )
}

/** A paid invoice on paper: explicit light colours, as in the hero. */
function InvoiceCard() {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        position: "absolute",
        left: CARD_LEFT,
        bottom: 56,
        width: CARD_WIDTH,
        padding: 24,
        borderRadius: 20,
        background: "#ffffff",
        color: "#18181b",
        boxShadow: "0 30px 60px -15px rgba(0,0,0,0.6)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 38,
              height: 38,
              borderRadius: 10,
              background: PRIMARY,
              color: "#ffffff",
              fontSize: 17,
              fontWeight: 500,
            }}
          >
            M
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 17, fontWeight: 500 }}>Mara Lind Studio</div>
            <div style={{ fontSize: 13, color: "#71717a" }}>Billed to Northwind Coffee Co.</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
          <div style={{ fontSize: 11, fontWeight: 500, letterSpacing: 1.6, color: "#a1a1aa" }}>INVOICE</div>
          <div style={{ fontSize: 14, fontWeight: 500 }}>2026-032</div>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 20, fontSize: 14 }}>
        {LINES.map(({ item, amount }) => (
          <div key={item} style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "#52525b" }}>{item}</span>
            <span>{amount}</span>
          </div>
        ))}
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          marginTop: 18,
          paddingTop: 16,
          borderTop: "1.5px dashed #e4e4e7",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 13, color: "#71717a" }}>Total</div>
          <div style={{ fontFamily: "Instrument Sans", fontWeight: 600, fontSize: 30, letterSpacing: -0.5 }}>{TOTAL}</div>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "6px 12px",
            borderRadius: 999,
            background: "#ecfdf5",
            color: "#047857",
            border: "1px solid rgba(5,150,105,0.15)",
            fontSize: 14,
            fontWeight: 500,
          }}
        >
          <Check size={15} color="#047857" />
          Paid
        </div>
      </div>
    </div>
  )
}

/** The notification from the hero's top-right corner. */
function PaymentToast() {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        position: "absolute",
        top: 48,
        right: 48,
        padding: "10px 18px 10px 10px",
        borderRadius: 18,
        background: "rgba(0,0,0,0.55)",
        border: "1px solid rgba(255,255,255,0.15)",
        color: "#ffffff",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: 34,
          height: 34,
          borderRadius: 999,
          background: EMERALD_500,
        }}
      >
        <Check size={18} color="#ffffff" />
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: 15, fontWeight: 500 }}>Payment received</div>
        <div style={{ fontSize: 13, color: "rgba(255,255,255,0.7)" }}>{`Northwind Coffee Co. · ${TOTAL}`}</div>
      </div>
    </div>
  )
}

export async function ogImage({
  eyebrow,
  title,
  subtitle,
  highlight,
}: {
  /** Small uppercase label above the title. */
  eyebrow: string
  title: string
  /** A second, dimmer line under the title, like the hero's "Skip the accounting software." */
  subtitle?: string
  /** A word of the title to draw the selection box around. */
  highlight?: string
}) {
  const { fonts, photo } = await loadAssets()
  const fontSize = titleSize(subtitle ? `${title} ${subtitle}` : title)

  return new ImageResponse(
    (
      <div style={{ display: "flex", position: "relative", width: W, height: H, background: STAGE, fontFamily: "DM Sans", color: "#ffffff" }}>
        {/* The photo, faded into the stage on its left edge as on desktop */}
        <img src={photo} width={PHOTO_WIDTH} height={H} style={{ position: "absolute", top: 0, right: 0 }} alt="" />
        <div
          style={{
            display: "flex",
            position: "absolute",
            top: 0,
            right: 0,
            width: PHOTO_WIDTH,
            height: H,
            // Solid at the seam so the photo has no visible edge, then clear by the middle
            backgroundImage: `linear-gradient(to right, ${STAGE} 0%, rgba(6,6,10,0.75) 14%, rgba(6,6,10,0.2) 36%, rgba(6,6,10,0) 60%)`,
          }}
        />
        <div
          style={{
            display: "flex",
            position: "absolute",
            top: 0,
            right: 0,
            width: PHOTO_WIDTH,
            height: H,
            backgroundImage: "linear-gradient(to top, rgba(6,6,10,0.55) 0%, rgba(6,6,10,0) 45%)",
          }}
        />

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            position: "absolute",
            top: 56,
            bottom: 56,
            left: PAD,
            width: TEXT_WIDTH,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 26, fontWeight: 500 }}>
            <Logo size={44} />
            Infinity Invoices
          </div>

          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
            <div
              style={{
                display: "flex",
                padding: "7px 14px",
                borderRadius: 999,
                border: "1px solid rgba(255,255,255,0.2)",
                color: "rgba(255,255,255,0.8)",
                fontSize: 14,
                fontWeight: 500,
                letterSpacing: 1.8,
                textTransform: "uppercase",
              }}
            >
              {eyebrow}
            </div>
            <div style={{ display: "flex", flexDirection: "column", marginTop: 26 }}>
              <Title title={title} highlight={highlight} fontSize={fontSize} />
              {subtitle && (
                <div
                  style={{
                    display: "flex",
                    marginTop: Math.round(fontSize * 0.06),
                    fontFamily: "Instrument Sans",
                    fontWeight: 600,
                    fontSize,
                    lineHeight: 1.04,
                    letterSpacing: -fontSize * 0.03,
                    color: "rgba(255,255,255,0.6)",
                  }}
                >
                  {subtitle}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: "flex", gap: 22, fontSize: 18, color: "rgba(255,255,255,0.7)" }}>
            {FACTS.map((fact) => (
              <div key={fact} style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <Check size={17} color={EMERALD_400} />
                {fact}
              </div>
            ))}
          </div>
        </div>

        <PaymentToast />
        <InvoiceCard />
      </div>
    ),
    { ...OG_SIZE, fonts },
  )
}
