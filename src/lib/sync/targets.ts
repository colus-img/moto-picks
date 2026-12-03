import type { Env } from '../../index.js'
import { getSeasons, getCategories, getEvents } from '../api/results.js'

export type SeasonRef = { id: string; year: number }
export type CategoryRef = { id: string; name: string }
export type EventRef = { id: string; seasonId: string; name: string; dateStart: string }

export type PastYearTargets = {
  year: number
  season?: SeasonRef
  category?: CategoryRef
  events: EventRef[]
}

export type SyncTargets = {
  current: SeasonRef
  category: CategoryRef
  events: EventRef[]
  nextEvent: EventRef
  past: PastYearTargets[]
}

export function normalizeEventName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()
}

export function pickNextEvent(events: readonly EventRef[], now = Date.now()): EventRef | undefined {
  const valid = events.filter((e) => e.dateStart && !Number.isNaN(new Date(e.dateStart).getTime()))
  const future = valid
    .filter((e) => new Date(e.dateStart).getTime() >= now)
    .sort((a, b) => new Date(a.dateStart).getTime() - new Date(b.dateStart).getTime())
  if (future[0]) return future[0]
  return valid.sort((a, b) => new Date(b.dateStart).getTime() - new Date(a.dateStart).getTime())[0]
}

const toEventRef = (e: { id: string; name: string; dateStart?: string }, seasonId: string): EventRef => ({
  id: e.id, name: e.name, dateStart: e.dateStart ?? '', seasonId,
})

export async function resolveTargets(env: Env, now = Date.now()): Promise<SyncTargets> {
  const seasons = await getSeasons(env)
  const currentYear = new Date(now).getUTCFullYear()
  const current = seasons.find((s) => s.year === currentYear) ?? seasons[0]
  if (!current) throw new Error('no seasons')

  const categories = await getCategories(env, current.id)
  const category = categories.find((c) => c.name.toLowerCase().includes('motogp')) ?? categories[0]
  if (!category) throw new Error('no categories')

  const events = (await getEvents(env, current.id)).map((e) => toEventRef(e, current.id))
  const nextEvent = pickNextEvent(events, now)
  if (!nextEvent) throw new Error('no events')

  const past: PastYearTargets[] = []
  for (let year = currentYear - 3; year < currentYear; year++) {
    const season = seasons.find((s) => s.year === year)
    if (!season) {
      past.push({ year, events: [] })
      continue
    }
    const pastCategories = await getCategories(env, season.id)
    const pastCategory = pastCategories.find((c) => c.name.toLowerCase().includes('motogp')) ?? pastCategories[0]
    const pastEvents = (await getEvents(env, season.id)).map((e) => toEventRef(e, season.id))
    past.push({ year, season, category: pastCategory, events: pastEvents })
  }

  return { current, category, events, nextEvent, past }
}
