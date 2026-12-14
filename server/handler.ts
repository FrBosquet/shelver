import type { Auth } from './auth.js'

/** What the client needs to know before showing account controls. */
export type AuthMethods = { accounts: boolean; google: boolean }

export const AUTH_METHODS_PATH = '/api/auth/methods'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
})

/**
 * Wraps Better Auth with an availability endpoint. When accounts are not configured,
 * every auth route answers 503 and the client hides its account controls.
 */
export function createAuthRequestHandler(resolve: () => { auth: Auth; google: boolean } | { unavailable: string }) {
  return async (request: Request): Promise<Response> => {
    const state = resolve()
    if (new URL(request.url).pathname === AUTH_METHODS_PATH) {
      const methods: AuthMethods = 'auth' in state ? { accounts: true, google: state.google } : { accounts: false, google: false }
      return request.method === 'GET' ? json(methods) : json({ message: 'Method not allowed.' }, 405)
    }
    if (!('auth' in state)) return json({ message: state.unavailable }, 503)
    return state.auth.handler(request)
  }
}
