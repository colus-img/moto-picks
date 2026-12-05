import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import type { Env } from '../index.js'
import { getDb } from '../../db/client.js'
import { predictions, sessions, riders, users } from '../../db/schema.js'
import type { AuthSessionData } from '../lib/auth/session.js'

const app = new Hono<{ Bindings: Env; Variables: { session: AuthSessionData } }>()

app.post('/predictions', async (c) => {
  const session = c.get('session')
  if (!session.userId) return c.text('unauthorized', 401)
  const db = getDb(c.env)
  const user = await db.select().from(users).where(eq(users.id, session.userId)).get()
  if (!user?.consentedAt) return c.text('consent required', 403)

  const body = await c.req.json<{ sessionId: string; first: string; second: string; third: string }>()
  const ids = [body.first, body.second, body.third]
  if (new Set(ids).size !== 3 || ids.some((id) => !id)) return c.text('duplicate rider', 400)

  const row = await db.select().from(sessions).where(eq(sessions.id, body.sessionId)).get()
  if (!row) return c.text('not found', 404)
  const remaining = Math.floor((new Date(row.deadlineAt).getTime() - Date.now()) / 1000)
  if (remaining <= 0 || row.resultFinalizedAt != null) return c.text('locked', 403)

  const available = await db.select().from(riders).where(eq(riders.isAbsent, false)).all()
  const valid = new Set(available.map((r) => r.id))
  if (!ids.every((id) => valid.has(id))) return c.text('invalid rider', 400)

  await db.insert(predictions).values({
    userId: session.userId, sessionId: body.sessionId,
    firstRiderId: body.first, secondRiderId: body.second, thirdRiderId: body.third,
    updatedAt: Date.now(), createdAt: Date.now(),
  }).onConflictDoUpdate({
    target: [predictions.userId, predictions.sessionId],
    set: { firstRiderId: body.first, secondRiderId: body.second, thirdRiderId: body.third, updatedAt: Date.now() },
  })
  return c.json({ ok: true })
})

export default app
