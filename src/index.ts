import { Hono } from 'hono'
import { and, eq } from 'drizzle-orm'
import { getDb } from '../db/client.js'
import { users, predictionScores, sessions, predictions as predictionsTable, riders } from '../db/schema.js'
import { expectedPoints } from './lib/ui/expected.js'
import type { AuthSessionData } from './lib/auth/session.js'
import { render } from './lib/render.js'
import layout from '../views/layout.slm'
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
import pages from './routes/pages.js'
import screens from './routes/screens.js'
import adminResults from './routes/adminResults.js'
import adminAi from './routes/adminAi.js'
import adminMaster from './routes/adminMaster.js'
import adminPreRace from './routes/adminPreRace.js'
import { getAiPrediction } from './lib/scoring/ai.js'
import { createAuthMiddleware } from './lib/auth/session.js'
import { requireAdmin } from './lib/auth/admin.js'
import { scheduled } from './crons/sync.js'
import type { D1Database, KVNamespace } from '@cloudflare/workers-types'
import { getLiveTiming } from './lib/api/live.js'
import { liveHeader, normalizeLiveTiming } from './lib/live/standings.js'

export { scheduled }

export interface Env {
  DB: D1Database
  CACHE: KVNamespace
  AUTH_SECRET: string
  ADMIN_USER_IDS?: string
  TURNSTILE_SECRET_KEY?: string
  TURNSTILE_HOSTNAME?: string
  TURNSTILE_ACTION?: string
}

const app = new Hono<{ Bindings: Env; Variables: { session: AuthSessionData } }>()

Object.assign(app, { scheduled })

app.use('*', async (c, next) => {
  if (!c.env?.AUTH_SECRET) return next()
  return createAuthMiddleware(() => c.env.AUTH_SECRET)(c, next)
})

app.route('/', pages)
app.route('/', screens)

app.get('/fragments/live', async (c) => {
  const race = c.req.query('race') ?? ''
  const session = c.get('session') as AuthSessionData | undefined
  const loggedIn = !!session?.userId
  try {
    const raw = await getLiveTiming(c.env)
    const items = normalizeLiveTiming(raw)
    let expected: { points: number; hitCount: number } | null = null
    if (loggedIn && race) {
      try {
        const db = getDb(c.env)
        const sess = await db.select().from(sessions).where(eq(sessions.id, race)).get()
        const pred = sess
          ? await db.select().from(predictionsTable)
              .where(and(eq(predictionsTable.userId, session!.userId!), eq(predictionsTable.sessionId, race))).get()
          : undefined
        if (sess && pred) {
          const riderRows = await db.select({ id: riders.id, number: riders.number }).from(riders).where(eq(riders.isAbsent, false)).all()
          const byNumber = new Map(riderRows.map((r) => [String(r.number), r.id]))
          const mapped = items.map((s) => ({
            position: s.position,
            riderId: byNumber.get(String(s.number)) ?? s.riderId,
          }))
          const kind = sess.kind === 'sprint' ? 'sprint' as const : 'race' as const
          expected = expectedPoints(kind, [
            { position: 1, riderId: pred.firstRiderId },
            { position: 2, riderId: pred.secondRiderId },
            { position: 3, riderId: pred.thirdRiderId },
          ], mapped)
        }
      } catch { /* 見込み点が取れなければ案内表示のまま */ }
    }
    return c.html(await live({ race, items, header: liveHeader(raw, race), expected, loggedIn }))
  } catch {
    return c.html(await live({ race, items: [], header: liveHeader(undefined, race), expected: null, loggedIn }))
  }
})

app.get('/races/:id/live', async (c) => {
  return c.html(await render(livePage, { id: c.req.param('id') }, layout))
})

app.use('/admin', requireAdmin)
app.use('/admin/*', requireAdmin)
app.route('/admin', admin)
app.route('/api/auth', authRoutes)
app.route('/api/me', meApi)
app.route('/api', uiData)
app.route('/consent', consentRoutes)
app.route('/api', predictions)
app.route('/api/sessions', deadline)
app.route('/api', ranking)
app.route('/admin/results', adminResults)
app.route('/admin', adminAi)
app.route('/admin', adminMaster)
app.route('/admin', adminPreRace)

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
