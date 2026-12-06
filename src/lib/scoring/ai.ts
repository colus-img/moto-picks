import { eq } from 'drizzle-orm'
import type { Env } from '../../index.js'
import { getDb } from '../../../db/client.js'
import { aiPredictions, aiScores, raceResults, sessions } from '../../../db/schema.js'
import { calculateScore, type Pick } from './points.js'

export async function scoreAi(env: Env, sessionId: string, kind: 'sprint' | 'race'): Promise<void> {
  const db = getDb(env)
  const row = await db.select().from(aiPredictions).where(eq(aiPredictions.sessionId, sessionId)).get()
  if (!row || row.status !== 'published') return
  const picks: Pick[] = [
    { position: 1, riderId: row.firstRiderId },
    { position: 2, riderId: row.secondRiderId },
    { position: 3, riderId: row.thirdRiderId },
  ]
  const results = await db.select().from(raceResults).where(eq(raceResults.sessionId, sessionId))
  const resolvedKind: 'sprint' | 'race' = kind === 'sprint' ? 'sprint' : 'race'
  const score = calculateScore(resolvedKind, picks, results)
  await db.insert(aiScores).values({ sessionId, points: score.points, hitCount: score.hitCount })
    .onConflictDoUpdate({ target: aiScores.sessionId, set: { points: score.points, hitCount: score.hitCount } })
}

export async function getAiPrediction(env: Env, sessionId: string) {
  const db = getDb(env)
  const row = await db.select().from(aiPredictions).where(eq(aiPredictions.sessionId, sessionId)).get()
  if (!row || row.status !== 'published') return null
  const sessionRow = await db.select().from(sessions).where(eq(sessions.id, sessionId)).get()
  const scoreRow = await db.select().from(aiScores).where(eq(aiScores.sessionId, sessionId)).get()
  return {
    sessionId,
    first: row.firstRiderId,
    second: row.secondRiderId,
    third: row.thirdRiderId,
    rationale: row.rationale ?? null,
    kind: sessionRow?.kind ?? 'race',
    points: scoreRow?.points ?? null,
    hitCount: scoreRow?.hitCount ?? null,
  }
}
