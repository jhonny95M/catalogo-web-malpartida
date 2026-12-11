import { existsSync } from 'node:fs'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema'

// Load angular-app/.env when present (see README "Database"); real env vars take precedence.
if (!process.env['DATABASE_URL'] && existsSync('.env')) process.loadEnvFile('.env')

// Reuse the pool across dev-server reloads to avoid exhausting connections.
const globalForDb = globalThis as unknown as { pgPool?: Pool }

export const pool = globalForDb.pgPool ?? new Pool({ connectionString: process.env['DATABASE_URL'] })
if (process.env['NODE_ENV'] !== 'production') globalForDb.pgPool = pool

export const db = drizzle(pool, { schema })
