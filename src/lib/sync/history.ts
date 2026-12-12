import { eq } from 'drizzle-orm'
import type { Env } from '../../index.js'
import { getDb } from '../../../db/client.js'
import { seasons, events, sessions, riders, raceResults } from '../../../db/schema.js'
import { getSessions, getClassification } from '../api/results.js'
import { normalizeSessionKind } from '../api/normalize.js'
import { calculateDeadline } from './schedule.js'
import { normalizeEventName, type EventRef, type SyncTargets } from './targets.js'
import type { SyncSummary } from './types.js'

export type { EventRef } from './targets.js'

const GENERIC_TOKENS = new Set(['grand', 'prix', 'gp', 'of', 'the', 'and'])

function significantTokens(name: string): string[] {
  return name.split(' ').filter((t) => t.length > 2 && !GENERIC_TOKENS.has(t))
}

export function matchPastEvent(
  candidateEvents: readonly EventRef[],
  targetName: string,
): EventRef | undefined {
  const target = normalizeEventName(targetName)
  const exact = candidateEvents.find((e) => normalizeEventName(e.name) === target)
  if (exact) return exact
  const tokens = significantTokens(target)
  if (tokens.length === 0) return undefined
  return candidateEvents.find((e) => {
    const name = significantTokens(normalizeEventName(e.name))
    return tokens.some((t) => name.includes(t))
  })
}

export async function syncHistory(env: Env, targets: SyncTargets): Promise<SyncSummary> {
  const db = getDb(env)
  let ok = 0
  let failed = 0
  let lastError: string | undefined

  for (const year of targets.past) {
    const flag = `motogp:history:${year.year}`
    if (await env.CACHE.get(flag)) continue
    if (!year.season || !year.category || year.events.length === 0) {
      failed++
      continue
    }
    try {
      const savedBefore = ok
      const existingSeason = await db.select().from(seasons).where(eq(seasons.id, year.season.id)).get()
      if (!existingSeason?.isOverridden) {
        await db.insert(seasons).values({ id: year.season.id, year: year.season.year })
          .onConflictDoUpdate({ target: seasons.id, set: { year: year.season.year } })
      }
      for (const e of year.events) {
        const existingEvent = await db.select().from(events).where(eq(events.id, e.id)).get()
        if (existingEvent?.isOverridden) continue
        await db.insert(events).values({
          id: e.id, seasonId: year.season.id, name: e.name, startDate: e.dateStart,
        }).onConflictDoUpdate({ target: events.id, set: { name: e.name, startDate: e.dateStart } })
      }
      const matched = matchPastEvent(year.events, targets.nextEvent.name)
      if (!matched) {
        failed++
        continue
      }
      const sessionList = await getSessions(env, matched.id, year.category.id)
      for (const s of sessionList) {
        const kind = normalizeSessionKind(s)
        const deadline = calculateDeadline(kind, s.dateStart ?? '')
        const existingSession = await db.select().from(sessions).where(eq(sessions.id, s.id)).get()
        if (existingSession?.isOverridden) continue
        await db.insert(sessions).values({
          id: s.id, eventId: matched.id, kind, deadlineAt: deadline ?? '',
        }).onConflictDoUpdate({ target: sessions.id, set: { kind, deadlineAt: deadline ?? '' } })
        const list = await getClassification(env, s.id, year.year)
        for (const item of list.slice(0, 5)) {
          const existing = await db.select().from(riders).where(eq(riders.id, item.rider.id)).get()
          if (!existing) {
            await db.insert(riders).values({
              id: item.rider.id,
              number: item.rider.number ?? 0,
              name: item.rider.name.trim(),
            }).onConflictDoNothing()
          }
          await db.insert(raceResults).values({
            sessionId: s.id,
            riderId: item.rider.id,
            position: item.position,
            basePoints: item.points ?? 0,
            bonus: 0,
            awardedPoints: item.points ?? 0,
          }).onConflictDoNothing()
          ok++
        }
      }
      if (ok === savedBefore) failed++
      else await env.CACHE.put(flag, new Date().toISOString())
    } catch (e) {
      failed++
      lastError = String(e)
    }
  }
  return [{ step: 'history', ok, failed, ...(lastError ? { error: lastError } : {}) }]
}
