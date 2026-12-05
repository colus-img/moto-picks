import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import type { Env } from '../index.js'
import { getDb } from '../../db/client.js'
import { sessions } from '../../db/schema.js'

const app = new Hono<{ Bindings: Env }>()

app.get('/:id', async (c) => {
  const row = await getDb(c.env).select().from(sessions).where(eq(sessions.id, c.req.param('id'))).get()
  if (!row) return c.text('not found', 404)
  const remaining = Math.max(0, Math.floor((new Date(row.deadlineAt).getTime() - Date.now()) / 1000))
  return c.json({ isLocked: remaining === 0 || row.resultFinalizedAt != null, remainingSeconds: remaining })
})

export default app
