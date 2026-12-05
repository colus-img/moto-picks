import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import type { Env } from '../index.js'
import { getDb } from '../../db/client.js'
import { aiPredictions } from '../../db/schema.js'
import { scoreAi } from '../lib/scoring/ai.js'

const localOnly = (host: string) => /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)

const ai = new Hono<{ Bindings: Env }>()

ai.post('/ai-predictions', async (c) => {
  if (!localOnly(c.req.header('host') ?? '')) return c.text('forbidden', 403)
  const body = await c.req.json<{
    sessionId: string
    first: string
    second: string
    third: string
    rationale?: string
    kind?: 'sprint' | 'race'
  }>()
  const ids = [body.first, body.second, body.third]
  if (new Set(ids).size !== 3 || ids.some((id) => !id)) return c.text('duplicate rider', 400)

  const db = getDb(c.env)
  await db.insert(aiPredictions).values({
    sessionId: body.sessionId,
    firstRiderId: body.first,
    secondRiderId: body.second,
    thirdRiderId: body.third,
    rationale: body.rationale ?? null,
  }).onConflictDoUpdate({
    target: aiPredictions.sessionId,
    set: {
      firstRiderId: body.first,
      secondRiderId: body.second,
      thirdRiderId: body.third,
      rationale: body.rationale ?? null,
    },
  })
  await scoreAi(c.env, body.sessionId, body.kind === 'sprint' ? 'sprint' : 'race')
  return c.json({ ok: true })
})

export default ai
