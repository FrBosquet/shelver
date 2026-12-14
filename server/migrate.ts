import { Pool } from 'pg'
import { getMigrations } from 'better-auth/db/migration'
import { authOptions } from './auth.js'
import { readAuthConfig } from './config.js'
import { createMailer } from './mailer.js'

/** Creates or updates the account tables in the database named by `DATABASE_URL`. */
export async function migrateAuthDatabase(env: Record<string, string | undefined>, log: (message: string) => void = console.info) {
  const result = readAuthConfig({ ...env, NODE_ENV: 'development' })
  if (!result.ok) throw new Error(result.reason)
  if (!result.config.databaseUrl) throw new Error('Set DATABASE_URL to the database to migrate.')
  const pool = new Pool({ connectionString: result.config.databaseUrl, max: 1 })
  try {
    const mailer = createMailer({ ...result.config.email, production: false })
    const migrations = await getMigrations(authOptions({ config: result.config, database: pool, mailer }))
    if (migrations.schemaProblems.length > 0) throw new Error(`Schema problems:\n${migrations.schemaProblems.join('\n')}`)
    const changes = migrations.toBeCreated.length + migrations.toBeAdded.length + migrations.toBeAddedIndexes.length
    if (changes === 0) { log('Account tables are up to date.'); return }
    log(`Applying ${migrations.toBeCreated.length} new tables, ${migrations.toBeAdded.length} column changes and ${migrations.toBeAddedIndexes.length} indexes…`)
    await migrations.runMigrations()
    log('Account tables are up to date.')
  } finally {
    await pool.end()
  }
}
