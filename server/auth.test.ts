import { describe, expect, it } from 'vitest'
import { createAuth, inMemoryDatabase } from './auth'
import { readAuthConfig, type AuthConfig } from './config'
import { createAuthRequestHandler } from './handler'
import type { Mail } from './mailer'

const baseURL = 'http://127.0.0.1:5173'

function setup(overrides: Partial<AuthConfig> = {}) {
  const result = readAuthConfig({ NODE_ENV: 'test' })
  if (!result.ok) throw new Error(result.reason)
  const mails: Mail[] = []
  const auth = createAuth({ config: { ...result.config, ...overrides }, database: inMemoryDatabase(), mailer: async (mail) => { mails.push(mail) } })
  const handle = createAuthRequestHandler(() => ({ auth, google: Boolean(overrides.google) }))
  let cookie = ''
  async function request(path: string, init: { method?: string; body?: unknown } = {}) {
    const headers = new Headers({ Origin: baseURL })
    if (init.body !== undefined) headers.set('Content-Type', 'application/json')
    if (cookie) headers.set('Cookie', cookie)
    const response = await handle(new Request(new URL(path, baseURL), { method: init.method ?? 'GET', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body), redirect: 'manual' }))
    const setCookies = response.headers.getSetCookie().map((value) => value.split(';')[0]).filter((value) => !value.endsWith('='))
    if (setCookies.length > 0) cookie = setCookies.join('; ')
    return response
  }
  const lastLink = () => {
    const match = mails.at(-1)?.text.match(/https?:\/\/\S+/)
    if (!match) throw new Error('No link in the last email.')
    return new URL(match[0])
  }
  return { mails, request, lastLink, clearCookies: () => { cookie = '' } }
}

const signUp = { name: 'Ada', email: 'ada@example.com', password: 'correct horse battery', callbackURL: `${baseURL}/?account=verified` }

describe('account API', () => {
  it('reports the available sign-in methods', async () => {
    expect(await (await setup().request('/api/auth/methods')).json()).toEqual({ accounts: true, google: false })
    const google = setup({ google: { clientId: 'id', clientSecret: 'secret' } })
    expect(await (await google.request('/api/auth/methods')).json()).toEqual({ accounts: true, google: true })
  })

  it('sends Google sign-in to Google with the app callback', async () => {
    const { request } = setup({ google: { clientId: 'client-id', clientSecret: 'secret' } })
    const response = await request('/api/auth/sign-in/social', { method: 'POST', body: { provider: 'google', callbackURL: `${baseURL}/` } })
    const target = new URL((await response.json()).url)
    expect(target.hostname).toBe('accounts.google.com')
    expect(target.searchParams.get('client_id')).toBe('client-id')
    expect(target.searchParams.get('redirect_uri')).toBe(`${baseURL}/api/auth/callback/google`)
  })

  it('reports accounts as unavailable without configuration', async () => {
    const handle = createAuthRequestHandler(() => ({ unavailable: 'Accounts are not available right now.' }))
    expect(await (await handle(new Request(`${baseURL}/api/auth/methods`))).json()).toEqual({ accounts: false, google: false })
    const response = await handle(new Request(`${baseURL}/api/auth/get-session`))
    expect(response.status).toBe(503)
  })

  it('requires a confirmed email before signing in with a password', async () => {
    const { mails, request, lastLink } = setup()
    const created = await request('/api/auth/sign-up/email', { method: 'POST', body: signUp })
    expect(created.status).toBe(200)
    expect(mails).toHaveLength(1)
    expect(mails[0]).toMatchObject({ to: 'ada@example.com', subject: 'Confirm your Game Shelver account' })

    const early = await request('/api/auth/sign-in/email', { method: 'POST', body: { email: signUp.email, password: signUp.password } })
    expect(early.status).toBe(403)
    expect((await early.json()).code).toBe('EMAIL_NOT_VERIFIED')
    expect(mails).toHaveLength(2)

    // The link resent on sign-in also returns to the app as confirmed.
    expect(lastLink().searchParams.get('callbackURL')).toBe(signUp.callbackURL)
    const verified = await request(lastLink().pathname + lastLink().search)
    expect(verified.status).toBe(302)
    expect(verified.headers.get('Location')).toBe(signUp.callbackURL)
    const session = await (await request('/api/auth/get-session')).json()
    expect(session.user).toMatchObject({ name: 'Ada', email: 'ada@example.com', emailVerified: true })
  })

  it('signs in and out with email and password', async () => {
    const { request, lastLink, clearCookies } = setup()
    await request('/api/auth/sign-up/email', { method: 'POST', body: signUp })
    await request(lastLink().pathname + lastLink().search)
    clearCookies()

    const wrong = await request('/api/auth/sign-in/email', { method: 'POST', body: { email: signUp.email, password: 'not the password' } })
    expect(wrong.status).toBe(401)
    const signedIn = await request('/api/auth/sign-in/email', { method: 'POST', body: { email: signUp.email, password: signUp.password } })
    expect(signedIn.status).toBe(200)
    expect((await (await request('/api/auth/get-session')).json()).user.email).toBe(signUp.email)

    await request('/api/auth/sign-out', { method: 'POST', body: {} })
    expect(await (await request('/api/auth/get-session')).json()).toBeNull()
  })

  it('resets a forgotten password through the emailed link', async () => {
    const { mails, request, lastLink, clearCookies } = setup()
    await request('/api/auth/sign-up/email', { method: 'POST', body: signUp })
    await request(lastLink().pathname + lastLink().search)
    clearCookies()

    const requested = await request('/api/auth/request-password-reset', { method: 'POST', body: { email: signUp.email, redirectTo: `${baseURL}/?account=reset-password` } })
    expect(requested.status).toBe(200)
    expect(mails.at(-1)?.subject).toBe('Reset your Game Shelver password')

    const redirect = await request(lastLink().pathname + lastLink().search)
    const location = new URL(redirect.headers.get('Location') ?? '')
    expect(location.searchParams.get('account')).toBe('reset-password')
    const token = location.searchParams.get('token')
    expect(token).toBeTruthy()

    const reset = await request('/api/auth/reset-password', { method: 'POST', body: { token, newPassword: 'a brand new password' } })
    expect(reset.status).toBe(200)
    const old = await request('/api/auth/sign-in/email', { method: 'POST', body: { email: signUp.email, password: signUp.password } })
    expect(old.status).toBe(401)
    const fresh = await request('/api/auth/sign-in/email', { method: 'POST', body: { email: signUp.email, password: 'a brand new password' } })
    expect(fresh.status).toBe(200)
  })

  it('does not reveal whether an email is already registered', async () => {
    const { mails, request, lastLink } = setup()
    await request('/api/auth/sign-up/email', { method: 'POST', body: signUp })
    await request(lastLink().pathname + lastLink().search)
    const again = await request('/api/auth/sign-up/email', { method: 'POST', body: { ...signUp, password: 'another password here' } })
    expect(again.status).toBe(200)
    expect(mails.filter((mail) => mail.subject.startsWith('Confirm'))).toHaveLength(1)
  })
})
