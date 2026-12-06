import { Hono } from 'hono'
import type { Env } from '../index.js'
import { finalizeSession } from '../lib/results/finalize.js'
import { recordAudit } from '../lib/auth/admin.js'
import type { AuthSessionData } from '../lib/auth/session.js'

const results = new Hono<{ Bindings: Env; Variables: { session: AuthSessionData } }>()

results.post('/refetch', async (c) => {
  const { sessionId, year } = await c.req.json<{ sessionId: string; year: number }>()
  const out = await finalizeSession(c.env, sessionId, year)
  const session = c.get('session') as AuthSessionData | undefined
  if (session?.userId) {
    await recordAudit(c.env, session.userId, 'results.refetch', 'session', sessionId, { year, ok: out.ok })
  }
  return c.json(out)
})

export default results
