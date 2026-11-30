import { drizzle, type DrizzleD1Database } from 'drizzle-orm/d1'
import type { Env } from '../src/index.js'
import * as schema from './schema.js'

export function getDb(env: Env): DrizzleD1Database<typeof schema> {
  return drizzle(env.DB, { schema })
}
