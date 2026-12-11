import { realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const projectDir = path.dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)

/**
 * @sparticuz/chromium unpacks Chromium at runtime from the .br archives in its `bin/` folder. It
 * finds them with a path built at runtime, so file tracing never sees them and the deployed
 * function has no browser ("The input directory … /bin does not exist"). This glob adds them.
 *
 * The package is looked up where pnpm really stores it (node_modules/.pnpm/…), because that is the
 * path the package computes at runtime; the apps/web/node_modules entry is only a symlink to it.
 */
function chromiumBinGlob() {
  const entry = realpathSync(require.resolve('@sparticuz/chromium')) // …/chromium/build/cjs/index.cjs
  const binDir = path.join(path.dirname(entry), '..', '..', 'bin')
  return `${path.relative(projectDir, binDir).split(path.sep).join('/')}/**/*`
}

// Every route that renders a PDF (lib/pdf/render.ts). Add new ones here, or they'll have no browser.
const pdfRoutes = [
  '/api/documents/pdf',
  '/api/refund-notes/pdf',
  '/api/send-invoice',
  '/api/send-refund-note',
  '/api/send-reminder',
  '/api/cron/invoicing',
  '/invoice/\\[token\\]/pdf', // keys are globs: the brackets are escaped to match literally
  '/mcp',
]

// Baseline security headers: no framing (clickjacking), no MIME sniffing, HTTPS only
const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
]

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@infinity/ui', '@infinity/db'],
  images: {
    unoptimized: true,
  },
  // Headless Chromium for PDF export must be required at runtime, not bundled.
  serverExternalPackages: ['puppeteer-core', '@sparticuz/chromium', 'playwright'],
  outputFileTracingIncludes: Object.fromEntries(pdfRoutes.map((route) => [route, [chromiumBinGlob()]])),
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
}

export default nextConfig
