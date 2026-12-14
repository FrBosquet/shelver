import { describe, expect, it } from 'vitest'
import { readAuthConfig } from './config'
import { createMailer, verificationMail } from './mailer'

const production = { NODE_ENV: 'production', BETTER_AUTH_SECRET: 'x'.repeat(32), BETTER_AUTH_URL: 'https://shelver.example/', DATABASE_URL: 'postgres://db', RESEND_API_KEY: 're_key' }

describe('account configuration', () => {
  it('works out of the box in development', () => {
    const result = readAuthConfig({ NODE_ENV: 'development' })
    expect(result.ok && result.config).toMatchObject({ production: false, baseURL: 'http://127.0.0.1:5173', databaseUrl: undefined, google: undefined })
  })

  it('lists missing production variables instead of failing the app', () => {
    expect(readAuthConfig({ NODE_ENV: 'production' })).toEqual({ ok: false, reason: 'Accounts are not configured. Missing: BETTER_AUTH_SECRET, BETTER_AUTH_URL, DATABASE_URL, RESEND_API_KEY.' })
    expect(readAuthConfig({ ...production, BETTER_AUTH_SECRET: 'short' })).toMatchObject({ ok: false })
  })

  it('reads a complete production configuration', () => {
    const result = readAuthConfig({ ...production, GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' })
    expect(result.ok && result.config).toMatchObject({ production: true, baseURL: 'https://shelver.example', google: { clientId: 'id', clientSecret: 'secret' } })
    const withoutGoogleSecret = readAuthConfig({ ...production, GOOGLE_CLIENT_ID: 'id' })
    expect(withoutGoogleSecret.ok && withoutGoogleSecret.config.google).toBeUndefined()
  })
})

describe('account email', () => {
  it('sends through Resend', async () => {
    const calls: [string, RequestInit][] = []
    const send = createMailer({ resendApiKey: 're_key', from: 'Shelver <hi@shelver.example>', production: true, fetch: async (url, init) => { calls.push([String(url), init ?? {}]); return new Response('{}') } })
    await send(verificationMail('ada@example.com', 'https://shelver.example/verify?token=a&b'))
    expect(calls[0][0]).toBe('https://api.resend.com/emails')
    expect(new Headers(calls[0][1].headers).get('Authorization')).toBe('Bearer re_key')
    const body = JSON.parse(String(calls[0][1].body))
    expect(body).toMatchObject({ from: 'Shelver <hi@shelver.example>', to: ['ada@example.com'], subject: 'Confirm your Game Shelver account' })
    expect(body.html).toContain('href="https://shelver.example/verify?token=a&#38;b"')
  })

  it('reports delivery failures', async () => {
    const send = createMailer({ resendApiKey: 're_key', from: 'a@b.c', production: true, fetch: async () => new Response('{}', { status: 422 }) })
    await expect(send(verificationMail('ada@example.com', 'https://x'))).rejects.toThrow('status 422')
    await expect(createMailer({ from: 'a@b.c', production: true })(verificationMail('a@b.c', 'https://x'))).rejects.toThrow('not configured')
  })

  it('prints email links during development', async () => {
    const logged: string[] = []
    await createMailer({ from: 'a@b.c', production: false, log: (message) => logged.push(message) })(verificationMail('ada@example.com', 'http://127.0.0.1:5173/verify'))
    expect(logged[0]).toContain('http://127.0.0.1:5173/verify')
  })
})
