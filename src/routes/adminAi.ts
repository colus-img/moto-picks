import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import type { Env } from '../index.js'
import { getDb } from '../../db/client.js'
import { aiPredictions } from '../../db/schema.js'
import { scoreAi } from '../lib/scoring/ai.js'
import { recordAudit } from '../lib/auth/admin.js'
import type { AuthSessionData } from '../lib/auth/session.js'

const ai = new Hono<{ Bindings: Env; Variables: { session: AuthSessionData } }>()

ai.post('/ai-predictions', async (c) => {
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
  const session = c.get('session') as AuthSessionData | undefined
  if (session?.userId) {
    await recordAudit(c.env, session.userId, 'ai.save', 'session', body.sessionId)
  }
  return c.json({ ok: true })
})

export default ai
