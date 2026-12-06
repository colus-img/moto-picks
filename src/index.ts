import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import { getDb } from '../db/client.js'
import { users, predictionScores } from '../db/schema.js'
import { render } from './lib/render.js'
import layout from '../views/layout.slm'
import home from '../views/pages/home.slm'
import live from '../views/fragments/live.slm'
import livePage from '../views/pages/live.slm'
import admin from './routes/admin.js'
import authRoutes from './routes/auth.js'
import { meApi } from './routes/me.js'
import uiData from './routes/uiData.js'
import consentRoutes from './routes/consent.js'
import predictions from './routes/predictions.js'
import deadline from './routes/deadline.js'
import ranking from './routes/ranking.js'
import adminResults from './routes/adminResults.js'
import adminAi from './routes/adminAi.js'
import { getAiPrediction } from './lib/scoring/ai.js'
import { createAuthMiddleware } from './lib/auth/session.js'
import { scheduled } from './crons/sync.js'
import type { D1Database, KVNamespace } from '@cloudflare/workers-types'
import { getLiveTiming } from './lib/api/live.js'
import { liveHeader, normalizeLiveTiming } from './lib/live/standings.js'

export { scheduled }

export interface Env {
  DB: D1Database
  CACHE: KVNamespace
  AUTH_SECRET: string
}

const app = new Hono<{ Bindings: Env }>()

Object.assign(app, { scheduled })

app.use('*', async (c, next) => {
  if (!c.env?.AUTH_SECRET) return next()
  return createAuthMiddleware(() => c.env.AUTH_SECRET)(c, next)
})

app.get('/', async (c) => {
  const body = await render(home, {}, layout)
  return c.html(body)
})

app.get('/fragments/live', async (c) => {
  const race = c.req.query('race') ?? ''
  try {
    const raw = await getLiveTiming(c.env)
    return c.html(await live({ race, items: normalizeLiveTiming(raw), header: liveHeader(raw, race) }))
  } catch {
    return c.html(await live({ race, items: [], header: liveHeader(undefined, race) }))
  }
})

app.get('/races/:id/live', async (c) => {
  return c.html(await render(livePage, { id: c.req.param('id') }, layout))
})

app.route('/admin', admin)
app.route('/api/auth', authRoutes)
app.route('/api', meApi)
app.route('/api', uiData)
app.route('/consent', consentRoutes)
app.route('/api', predictions)
app.route('/api/sessions', deadline)
app.route('/api', ranking)
app.route('/admin/results', adminResults)
app.route('/admin', adminAi)

app.get('/api/compare/:sessionId', async (c) => {
  const ai = await getAiPrediction(c.env, c.req.param('sessionId'))
  if (!ai) return c.json({ compared: false, ai: null, users: [] })
  const db = getDb(c.env)
  const rows = await db.select({
    username: users.username, points: predictionScores.points, hitCount: predictionScores.hitCount,
  }).from(predictionScores).innerJoin(users, eq(predictionScores.userId, users.id))
    .where(eq(predictionScores.sessionId, c.req.param('sessionId')))
  const classified = rows.map((r) => ({
    ...r,
    beatsAi: ai.points !== null && r.points > ai.points,
  }))
  return c.json({
    compared: ai.points !== null,
    ai: { points: ai.points, hitCount: ai.hitCount, rationale: ai.rationale },
    users: classified,
  })
})

export default app
