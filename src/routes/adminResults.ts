import { Hono } from 'hono'
import type { Env } from '../index.js'
import { finalizeSession } from '../lib/results/finalize.js'

const localOnly = (host: string) => /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)

const results = new Hono<{ Bindings: Env }>()

results.post('/refetch', async (c) => {
  if (!localOnly(c.req.header('host') ?? '')) return c.text('forbidden', 403)
  const { sessionId, year } = await c.req.json<{ sessionId: string; year: number }>()
  const out = await finalizeSession(c.env, sessionId, year)
  return c.json(out)
})

export default results
