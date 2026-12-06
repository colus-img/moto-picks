import { Hono } from 'hono'
import { asc, desc, eq } from 'drizzle-orm'
import type { Env } from '../index.js'
import type { AuthSessionData } from '../lib/auth/session.js'
import { recordAudit } from '../lib/auth/admin.js'
import { getDb } from '../../db/client.js'
import { aiPredictions, events, preRaceNotes, riders, sessions } from '../../db/schema.js'
import { publishAiPrediction, saveAiDraft } from './adminAi.js'
import { render } from '../lib/render.js'
import layout from '../../views/layout.slm'
import preRacePage from '../../views/pages/admin-pre-race.slm'

const app = new Hono<{ Bindings: Env; Variables: { session: AuthSessionData } }>()

function actor(c: { get: (k: 'session') => AuthSessionData | undefined }) {
  return c.get('session')?.userId ?? ''
}

app.get('/pre-race', async (c) => {
  const db = getDb(c.env)
  const [noteRows, riderRows, eventRows, sessionRows, aiRows] = await Promise.all([
    db.select().from(preRaceNotes).orderBy(desc(preRaceNotes.createdAt)).all(),
    db.select().from(riders).where(eq(riders.isAbsent, false)).orderBy(asc(riders.number), asc(riders.id)).all(),
    db.select().from(events).orderBy(asc(events.startDate)).all(),
    db.select().from(sessions).orderBy(desc(sessions.deadlineAt)).limit(50).all(),
    db.select().from(aiPredictions).all(),
  ])
  const nameById = new Map(riderRows.map((r) => [r.id, r.name]))
  const enrichedAi = aiRows.map((a) => ({
    ...a,
    firstName: nameById.get(a.firstRiderId) ?? a.firstRiderId,
    secondName: nameById.get(a.secondRiderId) ?? a.secondRiderId,
    thirdName: nameById.get(a.thirdRiderId) ?? a.thirdRiderId,
  }))
  return c.html(await render(preRacePage, { notes: noteRows, riders: riderRows, events: eventRows, sessions: sessionRows, aiPredictions: enrichedAi }, layout))
})

app.post('/pre-race/ai', async (c) => {
  const body = await c.req.parseBody()
  const input = {
    sessionId: String(body.sessionId ?? ''),
    first: String(body.first ?? ''),
    second: String(body.second ?? ''),
    third: String(body.third ?? ''),
    rationale: String(body.rationale ?? ''),
  }
  const ids = [input.first, input.second, input.third]
  if (!input.sessionId || new Set(ids).size !== 3 || ids.some((id) => !id)) return c.text('invalid riders', 400)
  await saveAiDraft(c.env, input)
  await recordAudit(c.env, actor(c), 'ai.save', 'session', input.sessionId)
  return c.redirect('/admin/pre-race?saved=1')
})

app.post('/pre-race/ai-publish', async (c) => {
  const body = await c.req.parseBody()
  const sessionId = String(body.sessionId ?? '')
  if (!sessionId) return c.text('sessionId required', 400)
  const published = await publishAiPrediction(c.env, sessionId)
  if (!published) return c.text('not found', 404)
  await recordAudit(c.env, actor(c), 'ai.publish', 'session', sessionId)
  return c.redirect('/admin/pre-race?saved=1')
})

app.post('/pre-race-notes', async (c) => {
  const body = await c.req.parseBody()
  const eventId = String(body.eventId ?? '')
  const kind = String(body.kind ?? 'memo')
  const title = String(body.title ?? '').trim()
  const text = String(body.body ?? '').trim()
  if (!eventId || !title || !text) return c.text('eventId, title and body required', 400)
  if (!['alert', 'course', 'memo'].includes(kind)) return c.text('invalid kind', 400)
  const eventRow = await getDb(c.env).select().from(events).where(eq(events.id, eventId)).get()
  if (!eventRow) return c.text('event not found', 404)
  const id = crypto.randomUUID()
  const now = Date.now()
  await getDb(c.env).insert(preRaceNotes).values({
    id,
    eventId,
    kind,
    title,
    body: text,
    isPublished: false,
    createdAt: now,
    updatedAt: now,
  })
  await recordAudit(c.env, actor(c), 'preRace.save', 'event', eventId, { id, kind })
  return c.json({ ok: true, id })
})

app.post('/pre-race-notes/:id/publish', async (c) => {
  const id = c.req.param('id')
  const existing = await getDb(c.env).select().from(preRaceNotes).where(eq(preRaceNotes.id, id)).get()
  if (!existing) return c.text('not found', 404)
  await getDb(c.env).update(preRaceNotes).set({ isPublished: true, updatedAt: Date.now() }).where(eq(preRaceNotes.id, id))
  await recordAudit(c.env, actor(c), 'preRace.publish', 'preRaceNote', id)
  return c.json({ ok: true })
})

export default app
