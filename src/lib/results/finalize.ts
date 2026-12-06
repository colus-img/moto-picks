import { eq } from 'drizzle-orm'
import type { Env } from '../../index.js'
import { getDb } from '../../../db/client.js'
import { predictions, raceResults, predictionScores, userScores, sessions, aiPredictions } from '../../../db/schema.js'
import { getClassification } from '../api/results.js'
import { basePoints, calculateScore, type Pick } from '../scoring/points.js'
import { scoreAi } from '../scoring/ai.js'

export async function finalizeSession(env: Env, sessionId: string, seasonYear: number): Promise<{ ok: boolean; points: number }> {
  const db = getDb(env)
  const sessionRow = await db.select().from(sessions).where(eq(sessions.id, sessionId)).get()
  const kind: 'sprint' | 'race' = sessionRow?.kind === 'sprint' ? 'sprint' : 'race'
  const preds = await db.select().from(predictions).where(eq(predictions.sessionId, sessionId))
  const results = await getClassification(env, sessionId, seasonYear)
  if (results.length === 0) return { ok: false, points: 0 }

  const exactPicks = new Set<string>()
  for (const p of preds) {
    if (p.firstRiderId) exactPicks.add(`1:${p.firstRiderId}`)
    if (p.secondRiderId) exactPicks.add(`2:${p.secondRiderId}`)
    if (p.thirdRiderId) exactPicks.add(`3:${p.thirdRiderId}`)
  }

  const rows = results.map((r, i) => {
    const position = r.position ?? i + 1
    const base = basePoints(kind, position)
    const awarded = base + (exactPicks.has(`${position}:${r.rider.id}`) ? base : 0)
    return {
      sessionId,
      riderId: r.rider.id,
      position,
      basePoints: base,
      bonus: 0,
      awardedPoints: awarded,
    }
  })
  for (const row of rows) {
    await db.insert(raceResults).values(row)
      .onConflictDoUpdate({ target: [raceResults.sessionId, raceResults.riderId], set: row })
  }

  let total = 0
  for (const p of preds) {
    const picks: Pick[] = [
      { position: 1, riderId: p.firstRiderId },
      { position: 2, riderId: p.secondRiderId },
      { position: 3, riderId: p.thirdRiderId },
    ]
    const score = calculateScore(kind, picks, rows)
    await db.insert(predictionScores).values({
      userId: p.userId, sessionId, points: score.points, hitCount: score.hitCount, updatedAt: Date.now(),
    }).onConflictDoUpdate({
      target: [predictionScores.userId, predictionScores.sessionId],
      set: { points: score.points, hitCount: score.hitCount, updatedAt: Date.now() },
    })
    total += score.points
  }

  const allScores = await db.select().from(predictionScores)
  const byUser = new Map<string, number>()
  for (const s of allScores) byUser.set(s.userId, (byUser.get(s.userId) ?? 0) + s.points)
  for (const [userId, points] of byUser) {
    await db.insert(userScores).values({ userId, totalPoints: points })
      .onConflictDoUpdate({ target: userScores.userId, set: { totalPoints: points } })
  }

  const aiRow = await db.select().from(aiPredictions).where(eq(aiPredictions.sessionId, sessionId)).get()
  if (aiRow?.status === 'published') {
    await scoreAi(env, sessionId, kind)
  }

  await db.update(sessions).set({ resultFinalizedAt: Date.now() }).where(eq(sessions.id, sessionId))
  await env.CACHE.delete(`motogp:finalize:pending:${sessionId}`)
  return { ok: true, points: total }
}
