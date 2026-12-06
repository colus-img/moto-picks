import { Hono } from 'hono'
import { asc, desc, eq } from 'drizzle-orm'
import type { Env } from '../index.js'
import type { AuthSessionData } from '../lib/auth/session.js'
import { recordAudit } from '../lib/auth/admin.js'
import { getDb } from '../../db/client.js'
import { circuits, events, riders, sessions, teams } from '../../db/schema.js'
import { render } from '../lib/render.js'
import layout from '../../views/layout.slm'
import masterPage from '../../views/pages/admin-master.slm'

const app = new Hono<{ Bindings: Env; Variables: { session: AuthSessionData } }>()

function actor(c: { get: (k: 'session') => AuthSessionData | undefined }) {
  return c.get('session')?.userId ?? ''
}

function normalizeIsoDate(value: string): string | null {
  const ms = Date.parse(value)
  if (Number.isNaN(ms)) return null
  return new Date(ms).toISOString().replace(/\.000Z$/, 'Z')
}

app.get('/master', async (c) => {
  const db = getDb(c.env)
  const [circuitRows, eventRows, sessionRows, riderRows, teamRows] = await Promise.all([
    db.select().from(circuits).orderBy(asc(circuits.name)).all(),
    db.select().from(events).orderBy(asc(events.startDate)).all(),
    db.select().from(sessions).orderBy(desc(sessions.deadlineAt)).limit(50).all(),
    db.select().from(riders).orderBy(asc(riders.number), asc(riders.id)).all(),
    db.select().from(teams).orderBy(asc(teams.name)).all(),
  ])
  return c.html(await render(masterPage, { circuits: circuitRows, events: eventRows, sessions: sessionRows, riders: riderRows, teams: teamRows }, layout))
})

app.post('/master/circuits', async (c) => {
  const body = await c.req.parseBody()
  const name = String(body.name ?? '').trim()
  if (!name) return c.text('name required', 400)
  const characteristics = String(body.characteristics ?? '')
  const db = getDb(c.env)
  const existing = await db.select().from(circuits).where(eq(circuits.name, name)).get()
  let id: string
  if (existing) {
    id = existing.id
    await db.update(circuits).set({ characteristics }).where(eq(circuits.id, id))
  } else {
    id = `manual:${crypto.randomUUID()}`
    await db.insert(circuits).values({ id, name, characteristics })
  }
  await recordAudit(c.env, actor(c), 'master.circuit', 'circuit', id, { name })
  return c.redirect('/admin/master?saved=1')
})

app.post('/master/events/:id', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.parseBody()
  const name = String(body.name ?? '').trim()
  const startDateRaw = String(body.startDate ?? '').trim()
  const startDate = normalizeIsoDate(startDateRaw)
  if (!name || !startDate) return c.text('name and startDate required', 400)
  const circuitIdRaw = String(body.circuitId ?? '').trim()
  const db = getDb(c.env)
  const existing = await db.select().from(events).where(eq(events.id, id)).get()
  if (!existing) return c.text('not found', 404)
  await db.update(events).set({
    name,
    startDate,
    circuitId: circuitIdRaw || null,
    isOverridden: true,
  }).where(eq(events.id, id))
  await recordAudit(c.env, actor(c), 'master.event', 'event', id, { name, startDate, circuitId: circuitIdRaw || null })
  return c.redirect('/admin/master?saved=1')
})

app.post('/master/sessions/:id', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.parseBody()
  const deadlineAt = normalizeIsoDate(String(body.deadlineAt ?? '').trim())
  if (!deadlineAt) return c.text('invalid deadlineAt', 400)
  const db = getDb(c.env)
  const existing = await db.select().from(sessions).where(eq(sessions.id, id)).get()
  if (!existing) return c.text('not found', 404)
  await db.update(sessions).set({ deadlineAt, isOverridden: true }).where(eq(sessions.id, id))
  await recordAudit(c.env, actor(c), 'master.session', 'session', id, { deadlineAt })
  return c.redirect('/admin/master?saved=1')
})

app.post('/master/riders/:id/absent', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.parseBody()
  const isAbsent = body.isAbsent === 'on' || body.isAbsent === 'true'
  const db = getDb(c.env)
  const existing = await db.select().from(riders).where(eq(riders.id, id)).get()
  if (!existing) return c.text('not found', 404)
  await db.update(riders).set({ isAbsent, isOverridden: true }).where(eq(riders.id, id))
  await recordAudit(c.env, actor(c), 'master.rider.absent', 'rider', id, { isAbsent })
  return c.redirect('/admin/master?saved=1')
})

app.post('/master/riders', async (c) => {
  const body = await c.req.parseBody()
  const name = String(body.name ?? '').trim()
  const number = Number.parseInt(String(body.number ?? ''), 10)
  if (!name || Number.isNaN(number)) return c.text('name and number required', 400)
  const teamIdRaw = String(body.teamId ?? '').trim()
  const id = `manual:${crypto.randomUUID()}`
  const db = getDb(c.env)
  await db.insert(riders).values({
    id,
    number,
    name,
    teamId: teamIdRaw || null,
    isAbsent: false,
    isOverridden: true,
  })
  await recordAudit(c.env, actor(c), 'master.rider.create', 'rider', id, { name, number })
  return c.redirect('/admin/master?saved=1')
})

export default app
