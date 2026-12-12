import { eq } from 'drizzle-orm'
import type { Env } from '../../index.js'
import { getDb } from '../../../db/client.js'
import { seasons, events, sessions } from '../../../db/schema.js'
import { getSessions } from '../api/results.js'
import { normalizeSessionKind } from '../api/normalize.js'
import { calculateDeadline } from './schedule.js'
import type { SyncSummary } from './types.js'
import type { SyncTargets } from './targets.js'

type SessionLike = { id?: string; shortname?: string; type?: string; number?: number | null; dateStart?: string }

export function fp1Start(sessions: readonly SessionLike[]): string | undefined {
  const fp1 = sessions.find((s) => {
    const name = (s.shortname ?? '').toLowerCase()
    const type = (s.type ?? '').toLowerCase()
    return name.includes('fp1') || name.includes('practice 1') ||
      type.includes('fp1') || type.includes('practice 1') ||
      (type === 'fp' && s.number === 1)
  })
  return fp1?.dateStart
}

export async function syncSchedule(env: Env, targets?: SyncTargets): Promise<SyncSummary> {
  const db = getDb(env)
  const summary: SyncSummary = []
  try {
    if (!targets) throw new Error('targets required')
    const { current, category } = targets
    const eventList = targets.events
    if (eventList.length === 0) throw new Error('no events')
    const existingSeason = await db.select().from(seasons).where(eq(seasons.id, current.id)).get()
    if (!existingSeason?.isOverridden) {
      await db.insert(seasons).values({ id: current.id, year: current.year })
        .onConflictDoUpdate({ target: seasons.id, set: { year: current.year } })
    }
    summary.push({ step: 'seasons', ok: 1, failed: 0 })
    summary.push({ step: 'categories', ok: 1, failed: 0 })

    for (const e of eventList) {
      const existingEvent = await db.select().from(events).where(eq(events.id, e.id)).get()
      if (existingEvent?.isOverridden) continue
      await db.insert(events).values({ id: e.id, seasonId: current.id, name: e.name, startDate: e.dateStart })
        .onConflictDoUpdate({ target: events.id, set: { name: e.name, startDate: e.dateStart } })
    }
    summary.push({ step: 'events', ok: eventList.length, failed: 0 })

    let ok = 0
    for (const e of eventList) {
      const list = await getSessions(env, e.id, category.id)
      const practiceStart = fp1Start(list)
      for (const s of list) {
        const kind = normalizeSessionKind(s)
        const start = kind === 'sprint' && practiceStart ? practiceStart : s.dateStart ?? ''
        const deadline = calculateDeadline(kind, start)
        const existingSession = await db.select().from(sessions).where(eq(sessions.id, s.id)).get()
        if (existingSession?.isOverridden) continue
        await db.insert(sessions).values({
          id: s.id, eventId: e.id, kind, deadlineAt: deadline ?? '',
        }).onConflictDoUpdate({ target: sessions.id, set: { kind, deadlineAt: deadline ?? '' } })
        ok++
      }
    }
    summary.push({ step: 'sessions', ok, failed: 0 })
  } catch (e) {
    summary.push({ step: 'schedule', ok: 0, failed: 1, error: String(e) })
  }
  return summary
}
