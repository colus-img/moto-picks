import { Hono } from 'hono'
import { and, asc, desc, eq, gte, isNotNull, isNull } from 'drizzle-orm'
import type { Env } from '../index.js'
import { getDb } from '../../db/client.js'
import { riders, sessions, raceResults, predictions, userScores, aiPredictions } from '../../db/schema.js'
import type { AuthSessionData } from '../lib/auth/session.js'
import { render } from '../lib/render.js'
import layout from '../../views/layout.slm'
import home from '../../views/pages/home.slm'
import predict from '../../views/pages/predict.slm'
import analysis from '../../views/pages/analysis.slm'
import countdown from '../../views/fragments/countdown.slm'

const app = new Hono<{ Bindings: Env; Variables: { session: AuthSessionData } }>()

async function loadNext(env: Env) {
  return getDb(env).select().from(sessions)
    .where(and(gte(sessions.deadlineAt, new Date().toISOString()), isNull(sessions.resultFinalizedAt)))
    .orderBy(asc(sessions.deadlineAt)).limit(1).get()
}

app.get('/', async (c) => {
  try {
  const db = getDb(c.env)
  const next = await loadNext(c.env)
  const session = c.get('session') as AuthSessionData | undefined
  let mine: { totalPoints: number; rank: number } | null = null
  if (session?.userId) {
    const myScore = await db.select().from(userScores).where(eq(userScores.userId, session.userId)).get()
    if (myScore) {
      const all = await db.select().from(userScores).all()
      const rank = all.filter((s) => s.totalPoints > myScore.totalPoints).length + 1
      mine = { totalPoints: myScore.totalPoints, rank }
    }
  }
  let ai: { first: string; second: string; third: string; rationale: string } | null = null
  if (next) {
    const row = await db.select().from(aiPredictions).where(eq(aiPredictions.sessionId, next.id)).get()
    if (row) {
      const allRiders = await db.select({ id: riders.id, name: riders.name }).from(riders).all()
      const nameOf = (id: string) => allRiders.find((r) => r.id === id)?.name ?? id
      ai = {
        first: nameOf(row.firstRiderId),
        second: nameOf(row.secondRiderId),
        third: nameOf(row.thirdRiderId),
        rationale: row.rationale ?? '',
      }
    }
  }
  return c.html(await render(home, { nextSessionId: next?.id ?? null, mine, ai }, layout))
  } catch {
    return c.html(await render(home, { nextSessionId: null, mine: null, ai: null }, layout))
  }
})

app.get('/fragments/countdown', async (c) => {
  const row = await getDb(c.env).select().from(sessions)
    .where(and(gte(sessions.deadlineAt, new Date().toISOString()), isNull(sessions.resultFinalizedAt)))
    .orderBy(asc(sessions.deadlineAt)).limit(1).get()
  const session = row
    ? {
        kind: row.kind,
        remainingSeconds: Math.max(0, Math.floor((new Date(row.deadlineAt).getTime() - Date.now()) / 1000)),
      }
    : null
  return c.html(await countdown({ session }))
})

app.get('/races/:id/predict', async (c) => {
  const sessionId = c.req.param('id')
  const db = getDb(c.env)
  const list = await db.select({ id: riders.id, name: riders.name })
    .from(riders).where(eq(riders.isAbsent, false)).orderBy(asc(riders.number), asc(riders.id)).limit(20).all()
  const session = c.get('session') as AuthSessionData | undefined
  const loggedIn = !!session?.userId
  let initial: Array<{ id: string; name: string } | null> = [null, null, null]
  if (loggedIn) {
    const pred = await db.select().from(predictions)
      .where(and(eq(predictions.userId, session!.userId!), eq(predictions.sessionId, sessionId))).get()
    if (pred) {
      const nameOf = (id: string) => list.find((r) => r.id === id)?.name ?? id
      initial = [
        { id: pred.firstRiderId, name: nameOf(pred.firstRiderId) },
        { id: pred.secondRiderId, name: nameOf(pred.secondRiderId) },
        { id: pred.thirdRiderId, name: nameOf(pred.thirdRiderId) },
      ]
    }
  }
  const initialSlotsJson = JSON.stringify(initial).replace(/</g, '\\u003c')
  return c.html(await render(predict, { sessionId, riders: list, loggedIn, initialSlotsJson }, layout))
})

app.get('/races/:id/analysis', async (c) => {
  const trend = await loadTrend(c.env)
  return c.html(await render(analysis, { trend }, layout))
})

async function loadTrend(env: Env) {
  const db = getDb(env)
  const list = await db.select().from(sessions)
    .where(isNotNull(sessions.resultFinalizedAt))
    .orderBy(desc(sessions.deadlineAt)).limit(3).all()
  const riderRows = await db.select({ id: riders.id, name: riders.name }).from(riders).orderBy(asc(riders.id)).all()
  const resultRows = await db.select().from(raceResults).all()
  return {
    sessions: list.map((s) => ({ sessionId: s.id, kind: s.kind, deadlineAt: s.deadlineAt })),
    riders: riderRows.map((r) => ({
      riderId: r.id,
      name: r.name,
      positions: list.map((s) => resultRows.find((x) => x.sessionId === s.id && x.riderId === r.id)?.position ?? null),
    })),
  }
}

export default app
