import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import type { Env } from '../index.js'
import { getDb } from '../../db/client.js'
import { aiPredictions, aiScores, sessions } from '../../db/schema.js'
import { scoreAi } from '../lib/scoring/ai.js'
import { recordAudit } from '../lib/auth/admin.js'
import type { AuthSessionData } from '../lib/auth/session.js'

const ai = new Hono<{ Bindings: Env; Variables: { session: AuthSessionData } }>()

export interface AiDraftInput {
  sessionId: string
  first: string
  second: string
  third: string
  rationale?: string
}

export async function saveAiDraft(env: Env, input: AiDraftInput): Promise<void> {
  const db = getDb(env)
  const existing = await db.select().from(aiPredictions).where(eq(aiPredictions.sessionId, input.sessionId)).get()
  if (existing?.status === 'published') {
    await db.delete(aiScores).where(eq(aiScores.sessionId, input.sessionId))
  }
  await db.insert(aiPredictions).values({
    sessionId: input.sessionId,
    firstRiderId: input.first,
    secondRiderId: input.second,
    thirdRiderId: input.third,
    rationale: input.rationale ?? null,
    status: 'draft',
    publishedAt: null,
  }).onConflictDoUpdate({
    target: aiPredictions.sessionId,
    set: {
      firstRiderId: input.first,
      secondRiderId: input.second,
      thirdRiderId: input.third,
      rationale: input.rationale ?? null,
      status: 'draft',
      publishedAt: null,
    },
  })
}

export async function publishAiPrediction(env: Env, sessionId: string): Promise<boolean> {
  const db = getDb(env)
  const row = await db.select().from(aiPredictions).where(eq(aiPredictions.sessionId, sessionId)).get()
  if (!row) return false
  await db.update(aiPredictions).set({ status: 'published', publishedAt: Date.now() }).where(eq(aiPredictions.sessionId, sessionId))
  const sessionRow = await db.select().from(sessions).where(eq(sessions.id, sessionId)).get()
  if (sessionRow?.resultFinalizedAt != null) {
    await scoreAi(env, sessionId, sessionRow.kind === 'sprint' ? 'sprint' : 'race')
  }
  return true
}

ai.post('/ai-predictions', async (c) => {
  const body = await c.req.json<AiDraftInput & { kind?: 'sprint' | 'race' }>()
  const ids = [body.first, body.second, body.third]
  if (!body.sessionId || new Set(ids).size !== 3 || ids.some((id) => !id)) return c.text('duplicate rider', 400)

  await saveAiDraft(c.env, body)
  const session = c.get('session') as AuthSessionData | undefined
  if (session?.userId) {
    await recordAudit(c.env, session.userId, 'ai.save', 'session', body.sessionId)
  }
  return c.json({ ok: true })
})

ai.post('/ai-predictions/publish', async (c) => {
  const body = await c.req.json<{ sessionId: string }>()
  if (!body.sessionId) return c.text('sessionId required', 400)
  const published = await publishAiPrediction(c.env, body.sessionId)
  if (!published) return c.text('not found', 404)
  const session = c.get('session') as AuthSessionData | undefined
  if (session?.userId) {
    await recordAudit(c.env, session.userId, 'ai.publish', 'session', body.sessionId)
  }
  return c.json({ ok: true })
})

export default ai
