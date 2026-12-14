// Creates or updates the account tables. Reads DATABASE_URL and the other account
// variables from the environment, or from .env / .env.local in the project root.
// Vite loads the TypeScript server modules, so no separate TypeScript runner is needed.
import { loadEnv, runnerImport } from 'vite'

const env = { ...loadEnv('development', process.cwd(), ''), ...process.env }
const { module } = await runnerImport('/server/migrate.ts', { configFile: false, logLevel: 'error' })
try {
  await module.migrateAuthDatabase(env)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
