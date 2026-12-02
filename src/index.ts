import { Hono } from 'hono'
import { render } from './lib/render.js'
import layout from '../views/layout.slm'
import home from '../views/pages/home.slm'
import live from '../views/fragments/live.slm'
import livePage from '../views/pages/live.slm'
import admin from './routes/admin.js'
import { scheduled } from './crons/sync.js'
import type { D1Database, KVNamespace } from '@cloudflare/workers-types'

export { scheduled }

export interface Env {
  DB: D1Database
  CACHE: KVNamespace
}

const app = new Hono()

Object.assign(app, { scheduled })

app.get('/', async (c) => {
  const body = await render(home, {}, layout)
  return c.html(body)
})

app.get('/fragments/live', async (c) => {
  const race = c.req.query('race') ?? ''
  const items = [
    { name: 'Rider A', points: 25 },
    { name: 'Rider B', points: 20 },
  ]
  return c.html(await live({ race, items }))
})

app.get('/races/:id/live', async (c) => {
  return c.html(await render(livePage, { id: c.req.param('id') }, layout))
})

app.route('/admin', admin)

export default app
