import type { Env } from '../../index.js'
import { getDb } from '../../../db/client.js'
import { raceResults } from '../../../db/schema.js'
import { getSessions, getClassification } from '../api/results.js'
import type { SyncSummary } from './types.js'

export async function syncHistory(env: Env, eventId: string, categoryId: string): Promise<SyncSummary> {
  const db = getDb(env)
  const summary: SyncSummary = []
  const currentYear = new Date().getUTCFullYear()
  let ok = 0
  let missing = 0
  for (let year = currentYear - 3; year < currentYear; year++) {
    try {
      const sessions = await getSessions(env, eventId, categoryId)
      for (const s of sessions) {
        const list = await getClassification(env, s.id, year)
        for (const item of list.slice(0, 5)) {
          await db.insert(raceResults).values({
            sessionId: s.id, riderId: item.rider.id, position: item.position,
            basePoints: item.points ?? 0, bonus: 0, awardedPoints: item.points ?? 0,
          }).onConflictDoNothing()
          ok++
        }
      }
    } catch {
      missing++
    }
  }
  summary.push({ step: 'history', ok, failed: missing })
  return summary
}
