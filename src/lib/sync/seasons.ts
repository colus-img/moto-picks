import type { Env } from '../../index.js'
import { getDb } from '../../../db/client.js'
import { seasons, events, sessions } from '../../../db/schema.js'
import { getSeasons, getCategories, getEvents, getSessions } from '../api/results.js'
import { normalizeSessionKind } from '../api/normalize.js'
import { calculateDeadline } from './schedule.js'
import type { SyncSummary } from './types.js'

export async function syncSchedule(env: Env): Promise<SyncSummary> {
  const db = getDb(env)
  const summary: SyncSummary = []
  try {
    const seasonList = await getSeasons(env)
    const current = seasonList.find((s) => s.year === new Date().getUTCFullYear()) ?? seasonList[0]
    if (!current) return [{ step: 'seasons', ok: 0, failed: 1, error: 'no seasons' }]
    await db.insert(seasons).values({ id: current.id, year: current.year })
      .onConflictDoUpdate({ target: seasons.id, set: { year: current.year } })
    summary.push({ step: 'seasons', ok: 1, failed: 0 })

    const categoryList = await getCategories(env, current.id)
    const category = categoryList.find((c) => c.name.toLowerCase().includes('motogp')) ?? categoryList[0]
    if (!category) return [...summary, { step: 'categories', ok: 0, failed: 1, error: 'no categories' }]
    summary.push({ step: 'categories', ok: 1, failed: 0 })

    const eventList = await getEvents(env, current.id)
    for (const e of eventList) {
      await db.insert(events).values({ id: e.id, seasonId: current.id, name: e.name, startDate: e.dateStart ?? '' })
        .onConflictDoUpdate({ target: events.id, set: { name: e.name, startDate: e.dateStart ?? '' } })
    }
    summary.push({ step: 'events', ok: eventList.length, failed: 0 })

    let ok = 0
    for (const e of eventList) {
      const list = await getSessions(env, e.id, category.id)
      for (const s of list) {
        const kind = normalizeSessionKind(s)
        const deadline = calculateDeadline(kind, s.dateStart ?? '')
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
