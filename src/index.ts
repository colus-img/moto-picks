import { Hono } from 'hono'
import { render } from './lib/render.js'
import layout from '../views/layout.slm'
import home from '../views/pages/home.slm'
import live from '../views/fragments/live.slm'
import livePage from '../views/pages/live.slm'
import admin from './routes/admin.js'
import authRoutes from './routes/auth.js'
import meRoutes from './routes/me.js'
import consentRoutes from './routes/consent.js'
import predictions from './routes/predictions.js'
import deadline from './routes/deadline.js'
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
app.route('/me', meRoutes)
app.route('/consent', consentRoutes)
app.route('/api', predictions)
app.route('/api/sessions', deadline)

export default app
