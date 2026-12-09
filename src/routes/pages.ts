import { Hono } from 'hono'
import { and, asc, desc, eq, gte, isNotNull, isNull } from 'drizzle-orm'
import type { Env } from '../index.js'
import { getDb } from '../../db/client.js'
import { riders, sessions, raceResults, predictions, userScores, aiPredictions, circuits, events, preRaceNotes } from '../../db/schema.js'
import type { AuthSessionData } from '../lib/auth/session.js'
import { pickableRiders } from '../lib/ui/picker.js'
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
    const row = await db.select().from(aiPredictions).where(and(eq(aiPredictions.sessionId, next.id), eq(aiPredictions.status, 'published'))).get()
    if (row && row.status === 'published') {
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
  const list = pickableRiders(await db.select({
    id: riders.id, name: riders.name, number: riders.number, isOverridden: riders.isOverridden,
  }).from(riders).where(eq(riders.isAbsent, false)).all())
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
  const extra = await loadAnalysisExtra(c.env, c.req.param('id'))
  const trend = await loadTrend(c.env)
  return c.html(await render(analysis, { trend, ...extra }, layout))
})

async function loadAnalysisExtra(env: Env, sessionId: string) {
  const db = getDb(env)
  const empty = { circuit: null, absentRiders: [] as Array<{ id: string; name: string }>, notes: [] as Array<{ kind: string; title: string; body: string }> }
  try {
    const sess = await db.select().from(sessions).where(eq(sessions.id, sessionId)).get()
    if (!sess) return empty
    const ev = await db.select().from(events).where(eq(events.id, sess.eventId)).get()
    const circuit = ev?.circuitId
      ? await db.select().from(circuits).where(eq(circuits.id, ev.circuitId)).get() ?? null
      : null
    const fetchedNotes = ev
      ? await db.select().from(preRaceNotes).where(and(eq(preRaceNotes.eventId, ev.id), eq(preRaceNotes.isPublished, true))).all()
      : []
    const kindOrder: Record<string, number> = { alert: 0, course: 1, memo: 2 }
    const notes = [...fetchedNotes].sort((a, b) =>
      (kindOrder[a.kind] ?? 9) - (kindOrder[b.kind] ?? 9) || a.createdAt - b.createdAt)
    const absentRiders = await db.select({ id: riders.id, name: riders.name }).from(riders)
      .where(eq(riders.isAbsent, true)).orderBy(asc(riders.number), asc(riders.id)).all()
    return { circuit, absentRiders, notes }
  } catch {
    return empty
  }
}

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
