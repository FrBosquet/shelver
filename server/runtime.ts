import { Pool } from 'pg'
import { createAuth, inMemoryDatabase, type Auth } from './auth.js'
import { readAuthConfig } from './config.js'
import { createAuthRequestHandler } from './handler.js'
import { createMailer } from './mailer.js'

let state: { auth: Auth; google: boolean } | { unavailable: string } | undefined

/** Builds the auth instance once per server instance from `process.env`. */
function resolveAuth() {
  if (state) return state
  const result = readAuthConfig(process.env)
  if (!result.ok) {
    console.warn(`[auth] ${result.reason}`)
    state = { unavailable: 'Accounts are not available right now.' }
    return state
  }
  const { config } = result
  let database
  if (config.databaseUrl) {
    database = new Pool({ connectionString: config.databaseUrl, max: 5 })
  } else {
    console.warn('[auth] DATABASE_URL is not set: development accounts live in memory and disappear when the server restarts.')
    database = inMemoryDatabase()
  }
  const mailer = createMailer({ ...config.email, production: config.production })
  state = { auth: createAuth({ config, database, mailer }), google: Boolean(config.google) }
  return state
}

export const handleAuthRequest = createAuthRequestHandler(resolveAuth)
