import { Hono } from 'hono'
import { eq, and, isNull, isNotNull, gte, desc, asc } from 'drizzle-orm'
import type { Env } from '../index.js'
import { getDb } from '../../db/client.js'
import { riders, sessions, predictions, raceResults } from '../../db/schema.js'
import type { AuthSessionData } from '../lib/auth/session.js'
import { pickableRiders } from '../lib/ui/picker.js'

const app = new Hono<{ Bindings: Env; Variables: { session: AuthSessionData } }>()

app.get('/riders', async (c) => {
  const list = pickableRiders(await getDb(c.env).select({
    id: riders.id,
    number: riders.number,
    name: riders.name,
    isOverridden: riders.isOverridden,
  }).from(riders).where(eq(riders.isAbsent, false)).all())
  return c.json(list.map(({ id, number, name }) => ({ id, number, name })))
})

app.get('/predictions/:sessionId', async (c) => {
  const session = c.get('session') as AuthSessionData | undefined
  if (!session?.userId) return c.text('unauthorized', 401)
  const row = await getDb(c.env).select({
    first: predictions.firstRiderId,
    second: predictions.secondRiderId,
    third: predictions.thirdRiderId,
  }).from(predictions).where(and(
    eq(predictions.userId, session.userId),
    eq(predictions.sessionId, c.req.param('sessionId')),
  )).get()
  return c.json(row ?? null)
})

app.get('/sessions/next', async (c) => {
  const row = await getDb(c.env).select().from(sessions)
    .where(and(gte(sessions.deadlineAt, new Date().toISOString()), isNull(sessions.resultFinalizedAt)))
    .orderBy(asc(sessions.deadlineAt)).limit(1).get()
  if (!row) return c.json(null)
  const remaining = Math.max(0, Math.floor((new Date(row.deadlineAt).getTime() - Date.now()) / 1000))
  return c.json({
    sessionId: row.id,
    raceId: row.eventId,
    kind: row.kind,
    deadlineAt: row.deadlineAt,
    remainingSeconds: remaining,
    isLocked: remaining === 0,
  })
})

app.get('/trend', async (c) => {
  const db = getDb(c.env)
  const list = await db.select().from(sessions)
    .where(isNotNull(sessions.resultFinalizedAt))
    .orderBy(desc(sessions.deadlineAt)).limit(3).all()
  const riderRows = await db.select({ id: riders.id, name: riders.name }).from(riders).orderBy(asc(riders.id)).all()
  const resultRows = await db.select().from(raceResults).all()
  const positions = riderRows.map((r) => ({
    riderId: r.id,
    name: r.name,
    positions: list.map((s) => resultRows.find((x) => x.sessionId === s.id && x.riderId === r.id)?.position ?? null),
  }))
  return c.json({
    sessions: list.map((s) => ({ sessionId: s.id, kind: s.kind, deadlineAt: s.deadlineAt })),
    riders: positions,
  })
})

export default app
