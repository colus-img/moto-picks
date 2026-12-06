import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import type { Env } from '../index.js'
import { getDb } from '../../db/client.js'
import { users } from '../../db/schema.js'
import type { AuthSessionData } from '../lib/auth/session.js'

const app = new Hono<{ Bindings: Env; Variables: { session: AuthSessionData } }>()

app.get('/', async (c) => {
  const session = c.get('session')
  if (!session.userId) return c.text('unauthorized', 401)
  const user = await getDb(c.env).select().from(users).where(eq(users.id, session.userId)).get()
  if (!user) return c.text('not found', 404)
  return c.json({ id: user.id, username: user.username, consentedAt: user.consentedAt })
})

const BANNED = ['admin', 'motogp', '公式']
app.patch('/', async (c) => {
  const session = c.get('session')
  if (!session.userId) return c.text('unauthorized', 401)
  let username: string
  try {
    ;({ username } = await c.req.json<{ username: string }>())
  } catch {
    return c.text('invalid body', 400)
  }
  if (!username || username.length > 24 || BANNED.some((w) => username.toLowerCase().includes(w))) {
    return c.text('invalid username', 400)
  }
  await getDb(c.env).update(users).set({ username }).where(eq(users.id, session.userId))
  return c.json({ username })
})

export const meApi = app
