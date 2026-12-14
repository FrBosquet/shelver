export type AuthConfig = {
  production: boolean
  baseURL: string
  secret: string
  databaseUrl?: string
  google?: { clientId: string; clientSecret: string }
  email: { resendApiKey?: string; from: string }
}

export type AuthConfigResult = { ok: true; config: AuthConfig } | { ok: false; reason: string }

type Env = Record<string, string | undefined>

export const DEVELOPMENT_BASE_URL = 'http://127.0.0.1:5173'
const DEVELOPMENT_SECRET = 'game-shelver-development-secret-do-not-use-in-production'
const DEFAULT_FROM = 'Game Shelver <onboarding@resend.dev>'

/**
 * Reads the account configuration from environment variables.
 *
 * Accounts are optional: a production deployment without the required variables
 * reports accounts as unavailable instead of failing, so the local editor keeps working.
 * Development falls back to a fixed secret and an in-memory database (see `runtime.ts`).
 */
export function readAuthConfig(env: Env): AuthConfigResult {
  const production = env.NODE_ENV === 'production'
  const value = (key: string) => env[key]?.trim() || undefined
  const secret = value('BETTER_AUTH_SECRET') ?? (production ? undefined : DEVELOPMENT_SECRET)
  const baseURL = value('BETTER_AUTH_URL') ?? (production ? undefined : DEVELOPMENT_BASE_URL)
  const databaseUrl = value('DATABASE_URL')
  const missing = [
    !secret && 'BETTER_AUTH_SECRET',
    !baseURL && 'BETTER_AUTH_URL',
    production && !databaseUrl && 'DATABASE_URL',
    production && !value('RESEND_API_KEY') && 'RESEND_API_KEY',
  ].filter(Boolean)
  if (missing.length > 0 || !secret || !baseURL) return { ok: false, reason: `Accounts are not configured. Missing: ${missing.join(', ')}.` }
  if (production && secret.length < 32) return { ok: false, reason: 'BETTER_AUTH_SECRET must be at least 32 characters.' }

  const clientId = value('GOOGLE_CLIENT_ID')
  const clientSecret = value('GOOGLE_CLIENT_SECRET')
  return {
    ok: true,
    config: {
      production,
      baseURL: baseURL.replace(/\/+$/, ''),
      secret,
      databaseUrl,
      google: clientId && clientSecret ? { clientId, clientSecret } : undefined,
      email: { resendApiKey: value('RESEND_API_KEY'), from: value('EMAIL_FROM') ?? DEFAULT_FROM },
    },
  }
}
