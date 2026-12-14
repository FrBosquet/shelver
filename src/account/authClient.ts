import { createAuthClient } from 'better-auth/react'

export const authClient = createAuthClient({ basePath: '/api/auth' })

export type AuthMethods = { accounts: boolean; google: boolean }

const unavailable: AuthMethods = { accounts: false, google: false }

/**
 * Asks the server which sign-in methods exist. Accounts are optional: when the API is
 * missing (static preview) or not configured, the app works locally without them.
 */
export async function loadAuthMethods(signal?: AbortSignal): Promise<AuthMethods> {
  try {
    const response = await fetch('/api/auth/methods', { signal, headers: { Accept: 'application/json' } })
    if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) return unavailable
    const body: unknown = await response.json()
    if (!body || typeof body !== 'object') return unavailable
    const { accounts, google } = body as Record<string, unknown>
    return { accounts: accounts === true, google: accounts === true && google === true }
  } catch {
    return unavailable
  }
}

/** Account links from emails land on the app with these query parameters. */
export type AccountLink = { kind: 'verified' } | { kind: 'reset-password'; token: string } | { kind: 'error'; message: string }

const linkErrors: Record<string, string> = {
  INVALID_TOKEN: 'This link is invalid or has expired. Request a new one.',
  TOKEN_EXPIRED: 'This link has expired. Request a new one.',
}

export function readAccountLink(url: URL): AccountLink | null {
  const account = url.searchParams.get('account')
  if (!account) return null
  const error = url.searchParams.get('error')
  if (error) return { kind: 'error', message: linkErrors[error] ?? 'This link could not be used. Try again.' }
  if (account === 'verified') return { kind: 'verified' }
  const token = url.searchParams.get('token')
  if (account === 'reset-password' && token) return { kind: 'reset-password', token }
  return null
}

/** Removes account parameters so a reload does not reuse a one-time token. */
export function clearAccountLink(url: URL): string {
  const next = new URL(url)
  for (const key of ['account', 'token', 'error']) next.searchParams.delete(key)
  return `${next.pathname}${next.search}${next.hash}`
}

export const accountCallbackURL = (kind: 'verified' | 'reset-password') => `${window.location.origin}/?account=${kind}`
