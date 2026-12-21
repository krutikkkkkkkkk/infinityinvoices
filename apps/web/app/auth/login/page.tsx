'use client'

import React from "react"

import { authClient } from '@/lib/auth/client'
import { authErrorMessage } from '@/lib/auth/error-message'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PasswordInput } from '@/components/ui/password-input'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useEffect } from 'react'
import { Badge } from '@/components/ui/badge'
import { AuthLayout } from '@/components/auth/auth-layout'

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  )
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
      <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
    </svg>
  )
}

export default function Page() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isGoogleLoading, setIsGoogleLoading] = useState(false)
  const [isGitHubLoading, setIsGitHubLoading] = useState(false)
  const [lastUsedMethod, setLastUsedMethod] = useState<string | null>(null)
  const [mounted, setMounted] = useState(false)
  // An app (e.g. an AI assistant connecting over MCP) sent the user here to sign in: Neon Auth
  // appends its signed authorization request to the URL, and the auth client forwards it.
  const [isOAuthVisit, setIsOAuthVisit] = useState(false)
  const [resuming, setResuming] = useState(false)
  const [oauthExpired, setOauthExpired] = useState(false)
  const router = useRouter()

  useEffect(() => {
    setMounted(true)
    const lastUsed = localStorage.getItem('lastLoginMethod')
    if (lastUsed) setLastUsedMethod(lastUsed)
    const params = new URLSearchParams(window.location.search)
    // A failed Google/GitHub sign-in comes back here with ?error=
    const message = params.get('error')
    if (message) setError(message)

    if (!params.has('client_id')) return
    setIsOAuthVisit(true)
    // `login` and `create` ask the user to sign in again, so continuing would come straight back
    if (/(login|create)/.test(params.get('prompt') ?? '')) return

    // Already signed in (or just back from Google/GitHub): carry on to the consent screen
    setResuming(true)
    ;(async () => {
      try {
        const { data: session } = await authClient.getSession()
        if (!session) return setResuming(false)
        // Keeps the loading state: the client navigates to the consent page or back to the app
        await authClient.oauth2.continue({ selected: true })
      } catch (error: unknown) {
        // 400: the request expired, and only the app that started it can start a new one
        if ((error as { status?: number } | undefined)?.status === 400) setOauthExpired(true)
        else setError(authErrorMessage(error))
        setResuming(false)
      }
    })()
  }, [])

  // Google/GitHub return to this page on an app sign-in, so the check above can continue it
  const socialCallbackURL = () => (isOAuthVisit ? window.location.href : `${window.location.origin}/dashboard`)
  // A first-time Google/GitHub sign-in creates the account here: send it through setup, unless it's an app sign-in
  const newUserCallbackURL = () => (isOAuthVisit ? window.location.href : `${window.location.origin}/onboarding`)

  const handleGitHubLogin = async () => {
    setIsGitHubLoading(true)
    setError(null)
    localStorage.setItem('lastLoginMethod', 'github')

    try {
      const { error } = await authClient.signIn.social({
        provider: 'github',
        callbackURL: socialCallbackURL(),
        newUserCallbackURL: newUserCallbackURL(),
        errorCallbackURL: `${window.location.origin}/auth/login`,
      })
      if (error) throw error
    } catch (error: unknown) {
      setError(authErrorMessage(error))
      setIsGitHubLoading(false)
    }
  }

  const handleGoogleLogin = async () => {
    setIsGoogleLoading(true)
    setError(null)
    localStorage.setItem('lastLoginMethod', 'google')

    try {
      const { error } = await authClient.signIn.social({
        provider: 'google',
        callbackURL: socialCallbackURL(),
        newUserCallbackURL: newUserCallbackURL(),
        errorCallbackURL: `${window.location.origin}/auth/login`,
      })
      if (error) throw error
    } catch (error: unknown) {
      setError(authErrorMessage(error))
      setIsGoogleLoading(false)
    }
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError(null)

    try {
      localStorage.setItem('lastLoginMethod', 'email')
      const { data, error } = await authClient.signIn.email({ email, password })
      if (error) throw error
      // On an app sign-in the auth client is already navigating to the consent screen
      if ((data as { redirect?: boolean } | null)?.redirect) return
      router.push('/dashboard')
      router.refresh()
    } catch (error: unknown) {
      setError(authErrorMessage(error))
    } finally {
      setIsLoading(false)
    }
  }

  if (resuming || oauthExpired) {
    return (
      <AuthLayout>
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">{oauthExpired ? 'This sign-in link has expired' : 'Signing you in...'}</CardTitle>
            <CardDescription role={oauthExpired ? 'alert' : 'status'}>
              {oauthExpired
                ? 'Go back to the app you were connecting and start again.'
                : 'One moment while we continue to the app you are connecting.'}
            </CardDescription>
          </CardHeader>
        </Card>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">Login</CardTitle>
            <CardDescription>
              {isOAuthVisit
                ? 'Sign in to connect an app to your Infinity Invoices account'
                : 'Enter your email below to login to your account'}
            </CardDescription>
          </CardHeader>
          <CardContent>
              <form onSubmit={handleLogin}>
                <div className="flex flex-col gap-6">
                  <div className="grid gap-2">
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="m@example.com"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                  <div className="grid gap-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password">Password</Label>
                      <Link
                        href="/auth/forgot-password"
                        className="text-sm text-muted-foreground underline-offset-4 hover:underline"
                      >
                        Forgot password?
                      </Link>
                    </div>
                    <PasswordInput
                      id="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                  {error && <p className="text-sm text-red-500">{error}</p>}
                  <div className="relative">
                    <Button type="submit" className="w-full" disabled={isLoading || isGoogleLoading}>
                      {isLoading ? 'Logging in...' : 'Login'}
                    </Button>
                    {mounted && lastUsedMethod === 'email' && (
                      <Badge variant="secondary" className="absolute -top-2 -right-2 text-[10px] px-1.5 py-0.5">
                        Last used
                      </Badge>
                    )}
                  </div>
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                      <span className="bg-card px-2 text-muted-foreground">Or continue with</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="relative">
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full"
                        onClick={handleGoogleLogin}
                        disabled={isLoading || isGoogleLoading || isGitHubLoading}
                      >
                        {isGoogleLoading ? (
                          '...'
                        ) : (
                          <>
                            <GoogleIcon />
                            Google
                          </>
                        )}
                      </Button>
                      {mounted && lastUsedMethod === 'google' && (
                        <Badge variant="secondary" className="absolute -top-2 -right-2 text-[10px] px-1.5 py-0.5">
                          Last used
                        </Badge>
                      )}
                    </div>
                    <div className="relative">
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full"
                        onClick={handleGitHubLogin}
                        disabled={isLoading || isGoogleLoading || isGitHubLoading}
                      >
                        {isGitHubLoading ? (
                          '...'
                        ) : (
                          <>
                            <GitHubIcon />
                            GitHub
                          </>
                        )}
                      </Button>
                      {mounted && lastUsedMethod === 'github' && (
                        <Badge variant="secondary" className="absolute -top-2 -right-2 text-[10px] px-1.5 py-0.5">
                          Last used
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>
                <div className="mt-4 text-center text-sm">
                  Don&apos;t have an account?{' '}
                  <Link
                    href="/auth/sign-up"
                    className="underline underline-offset-4"
                  >
                    Sign up
                  </Link>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </AuthLayout>
    )
  }
