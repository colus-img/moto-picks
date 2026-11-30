import { Hono } from 'hono'
import type { Env } from '../index.js'
import { syncSchedule } from '../lib/sync/seasons.js'

const app = new Hono<{ Bindings: Env }>()

app.post('/sync', async (c) => {
  const host = c.req.header('host') ?? ''
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return c.text('forbidden', 403)
  const summary = await syncSchedule(c.env)
  return c.json(summary)
})

export { app as adminRoutes }
export default app
