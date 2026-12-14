import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import type { IncomingMessage, ServerResponse } from 'node:http'

type NodeMiddleware = (request: IncomingMessage, response: ServerResponse) => Promise<void>

/** Mounts the account API (Vercel's /api/auth Function) on the dev server. */
function accountApi(): Plugin {
  return {
    name: 'game-shelver-account-api',
    apply: 'serve',
    configureServer(server) {
      if (process.env.VITEST) return
      // Server-only variables (no VITE_ prefix) from .env files, without overriding the shell.
      const env = loadEnv(server.config.mode, server.config.envDir || process.cwd(), '')
      for (const [key, value] of Object.entries(env)) process.env[key] ??= value
      server.middlewares.use(async (request, response, next) => {
        if (!request.url?.startsWith('/api/auth')) return next()
        try {
          const { authDevMiddleware } = await server.ssrLoadModule('/server/devMiddleware.ts') as { authDevMiddleware: NodeMiddleware }
          await authDevMiddleware(request, response)
        } catch (error) {
          next(error)
        }
      })
    },
  }
}

export default defineConfig({ plugins: [react(), accountApi()] })
