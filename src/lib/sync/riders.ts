import type { Env } from '../../index.js'
import { getDb } from '../../../db/client.js'
import { riders, teams } from '../../../db/schema.js'
import { getRiders, getTeams, getEntry } from '../api/broadcast.js'
import { normalizeRider } from '../api/normalize.js'
import { eq } from 'drizzle-orm'
import type { SyncSummary } from './types.js'

export async function syncRiders(env: Env, eventId: string, categoryId: string, seasonYear: number): Promise<SyncSummary> {
  const db = getDb(env)
  const summary: SyncSummary = []
  try {
    const list = await getEntry(env, eventId, categoryId)
    let ok = 0
    for (const raw of list) {
      const r = normalizeRider(raw)
      const existing = await db.select().from(riders).where(eq(riders.id, r.id)).get()
      if (existing?.isOverridden) continue
      await db.insert(riders).values({ id: r.id, number: r.number, name: r.name })
        .onConflictDoUpdate({ target: riders.id, set: { number: r.number, name: r.name } })
      ok++
    }
    summary.push({ step: 'riders', ok, failed: 0 })
  } catch (e) {
    summary.push({ step: 'riders', ok: 0, failed: 1, error: String(e) })
  }
  try {
    const list = await getTeams(env, categoryId, seasonYear)
    for (const t of list) {
      await db.insert(teams).values({ id: t.id, name: t.name })
        .onConflictDoUpdate({ target: teams.id, set: { name: t.name } })
    }
    summary.push({ step: 'teams', ok: list.length, failed: 0 })
  } catch (e) {
    summary.push({ step: 'teams', ok: 0, failed: 1, error: String(e) })
  }
  return summary
}
