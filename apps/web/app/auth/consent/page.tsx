'use client'

import { useEffect, useState } from 'react'
import { CheckIcon, TriangleAlertIcon, XIcon } from 'lucide-react'
import { authClient } from '@/lib/auth/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AuthLayout } from '@/components/auth/auth-layout'

// Where Neon Auth (the OAuth server behind the MCP endpoint) sends a signed-in user to approve an
// app. The URL carries the signed authorization request; authClient.oauth2.consent() returns it
// unchanged, so this page never builds a redirect itself.

// What an access token for the MCP endpoint lets an app do (lib/mcp/tools). OAuth scopes only cover
// the user's identity, so this is what the user is really agreeing to.
const CAN = [
  'See your business profile, clients, products, invoices and quotations',
  'Create and edit invoices, quotations, clients and products',
  'Record payments and issue credit notes',
  'Email invoices and payment reminders to your clients (Pro)',
]
const CANNOT = ['Delete your documents or clients', 'Change your plan, billing or sign-in details']

const FAILED = 'This request could not be completed. Go back to the app and try again.'

interface Request {
  clientName: string
  /** Host the app is hosted on, when it says. */
  clientHost: string | null
  /** Host the user is sent back to with the authorization. */
  redirectHost: string | null
  isLocal: boolean
}

function hostOf(url: string | null | undefined): string | null {
  try {
    return url ? new URL(url).host : null
  } catch {
    return null
  }
}

const isLoopback = (url: string | null) => {
  try {
    return url ? ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname) : false
  } catch {
    return false
  }
}

export default function ConsentPage() {
  const [request, setRequest] = useState<Request | null>(null)
  const [email, setEmail] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [answering, setAnswering] = useState<'allow' | 'deny' | null>(null)

  // Read the query in an effect: the page also renders on the server, where `window` is undefined
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const clientId = params.get('client_id')
    if (!clientId) return setError(FAILED)
    const redirectUri = params.get('redirect_uri')

    ;(async () => {
      try {
        const [{ data: session }, { data: client }] = await Promise.all([
          authClient.getSession(),
          authClient.oauth2.publicClient({ query: { client_id: clientId } }),
        ])
        const info = client as { client_name?: string; client_uri?: string } | null
        setEmail(session?.user?.email ?? null)
        setRequest({
          clientName: info?.client_name?.trim() || 'An app',
          clientHost: hostOf(info?.client_uri),
          redirectHost: hostOf(redirectUri),
          isLocal: isLoopback(redirectUri),
        })
      } catch {
        setError(FAILED)
      }
    })()
  }, [])

  // consent() navigates the browser itself, to the app with a code (allow) or an error (deny)
  const answer = async (accept: boolean) => {
    setAnswering(accept ? 'allow' : 'deny')
    try {
      await authClient.oauth2.consent({ accept })
    } catch {
      setError(FAILED)
      setAnswering(null)
    }
  }

  if (error || !request) {
    return (
      <AuthLayout>
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">{error ? "This request can't continue" : 'Loading...'}</CardTitle>
            <CardDescription role={error ? 'alert' : 'status'}>
              {error ?? 'Checking the app that wants to connect.'}
            </CardDescription>
          </CardHeader>
        </Card>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl text-balance">
            Connect {request.clientName} to Infinity Invoices?
          </CardTitle>
          <CardDescription>
            {email ? (
              <>
                It will act as <span className="font-medium text-foreground">{email}</span>.
              </>
            ) : (
              'It will act as you.'
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">{request.clientName} will be able to:</p>
            <ul className="flex flex-col gap-1.5 text-sm text-muted-foreground">
              {CAN.map((item) => (
                <li key={item} className="flex gap-2">
                  <CheckIcon className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">It won&apos;t be able to:</p>
            <ul className="flex flex-col gap-1.5 text-sm text-muted-foreground">
              {CANNOT.map((item) => (
                <li key={item} className="flex gap-2">
                  <XIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex gap-2 rounded-md border p-3 text-xs text-muted-foreground">
            <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>
              Only allow apps you trust: the name above comes from the app and isn&apos;t verified.{' '}
              {request.clientHost && <>It says it is hosted at <span className="font-medium text-foreground">{request.clientHost}</span>. </>}
              {request.isLocal ? (
                <>You&apos;ll be sent back to an app running on this device ({request.redirectHost}). Continue only if you started this from an app on this computer.</>
              ) : request.redirectHost ? (
                <>You&apos;ll be sent back to <span className="font-medium text-foreground">{request.redirectHost}</span>.</>
              ) : null}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" onClick={() => answer(false)} disabled={answering !== null}>
              {answering === 'deny' ? 'Cancelling...' : 'Deny'}
            </Button>
            <Button type="button" onClick={() => answer(true)} disabled={answering !== null}>
              {answering === 'allow' ? 'Connecting...' : 'Allow'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </AuthLayout>
  )
}
