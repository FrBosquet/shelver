import { betterAuth, type BetterAuthOptions } from 'better-auth'
import { memoryAdapter } from 'better-auth/adapters/memory'
import type { AuthConfig } from './config.js'
import { resetPasswordMail, verificationMail, type Mailer } from './mailer.js'

type AuthDependencies = { config: AuthConfig; database: BetterAuthOptions['database']; mailer: Mailer }

/**
 * Links resent on sign-in carry no callback. Every confirmation link returns to the app
 * with `?account=verified`, so the app can tell the user their email is confirmed.
 */
export function withVerifiedCallback(url: string, baseURL: string) {
  const link = new URL(url)
  link.searchParams.set('callbackURL', `${baseURL}/?account=verified`)
  return link.href
}

export function authOptions({ config, database, mailer }: AuthDependencies) {
  return {
    appName: 'Game Shelver',
    baseURL: config.baseURL,
    basePath: '/api/auth',
    secret: config.secret,
    database,
    trustedOrigins: config.production ? [config.baseURL] : [config.baseURL, 'http://localhost:5173', 'http://127.0.0.1:5173'],
    telemetry: { enabled: false },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 8,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => mailer(resetPasswordMail(user.email, url)),
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) => mailer(verificationMail(user.email, withVerifiedCallback(url, config.baseURL))),
    },
    socialProviders: config.google ? { google: { clientId: config.google.clientId, clientSecret: config.google.clientSecret, prompt: 'select_account' } } : {},
    rateLimit: { enabled: config.production },
  } satisfies BetterAuthOptions
}

/** Development and test database: accounts disappear when the process ends. */
export const inMemoryDatabase = () => memoryAdapter({ user: [], session: [], account: [], verification: [] })

export const createAuth = (dependencies: AuthDependencies) => betterAuth(authOptions(dependencies))
export type Auth = ReturnType<typeof createAuth>
