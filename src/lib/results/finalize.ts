import { eq } from 'drizzle-orm'
import type { Env } from '../../index.js'
import { getDb } from '../../../db/client.js'
import { predictions, raceResults, predictionScores, userScores, sessions } from '../../../db/schema.js'
import { getClassification } from '../api/results.js'
import { calculateScore, type Pick } from '../scoring/points.js'

export async function finalizeSession(env: Env, sessionId: string, seasonYear: number): Promise<{ ok: boolean; points: number }> {
  const db = getDb(env)
  const results = await getClassification(env, sessionId, seasonYear)
  if (results.length === 0) return { ok: false, points: 0 }

  const rows = results.map((r, i) => ({
    sessionId,
    riderId: r.rider.id,
    position: r.position ?? i + 1,
    basePoints: r.points ?? 0,
    bonus: 0,
    awardedPoints: r.points ?? 0,
  }))
  for (const row of rows) {
    await db.insert(raceResults).values(row)
      .onConflictDoUpdate({ target: [raceResults.sessionId, raceResults.riderId], set: row })
  }

  const preds = await db.select().from(predictions).where(eq(predictions.sessionId, sessionId))
  const sessionRow = await db.select().from(sessions).where(eq(sessions.id, sessionId)).get()
  const kind: 'sprint' | 'race' = sessionRow?.kind === 'sprint' ? 'sprint' : 'race'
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

  await db.update(sessions).set({ resultFinalizedAt: Date.now() }).where(eq(sessions.id, sessionId))
  await env.CACHE.delete(`motogp:finalize:pending:${sessionId}`)
  return { ok: true, points: total }
}
