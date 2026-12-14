import { toNodeHandler } from 'better-auth/node'
import { handleAuthRequest } from './runtime.js'

/** Serves /api/auth from the Vite dev server with the same handler as the Vercel Function. */
export const authDevMiddleware = toNodeHandler(handleAuthRequest)
