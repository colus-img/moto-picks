import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import type { Env } from '../index.js'
import { getDb } from '../../db/client.js'
import { users } from '../../db/schema.js'
import type { AuthSessionData } from '../lib/auth/session.js'

const app = new Hono<{ Bindings: Env; Variables: { session: AuthSessionData } }>()

app.post('/', async (c) => {
  const session = c.get('session')
  if (!session.userId) return c.text('unauthorized', 401)
  const now = Date.now()
  await getDb(c.env).update(users).set({ consentedAt: now }).where(eq(users.id, session.userId))
  return c.json({ consentedAt: now })
})

export default app
