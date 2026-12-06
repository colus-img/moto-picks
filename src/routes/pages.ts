import { Hono } from 'hono'
import { and, asc, desc, eq, gte, isNotNull, isNull } from 'drizzle-orm'
import type { Env } from '../index.js'
import { getDb } from '../../db/client.js'
import { riders, sessions, raceResults } from '../../db/schema.js'
import { render } from '../lib/render.js'
import layout from '../../views/layout.slm'
import home from '../../views/pages/home.slm'
import predict from '../../views/pages/predict.slm'
import analysis from '../../views/pages/analysis.slm'
import countdown from '../../views/fragments/countdown.slm'

const app = new Hono<{ Bindings: Env }>()

app.get('/', async (c) => {
  return c.html(await render(home, {}, layout))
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
  const list = await getDb(c.env).select({ id: riders.id, name: riders.name })
    .from(riders).where(eq(riders.isAbsent, false)).orderBy(asc(riders.id)).all()
  return c.html(await render(predict, { sessionId, riders: list }, layout))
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
