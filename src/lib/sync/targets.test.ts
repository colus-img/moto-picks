import { describe, expect, it, vi } from 'vitest'
import type { Env } from '../../index.js'

const api = vi.hoisted(() => {
  const seasons = [
    { id: 's-2023', year: 2023 },
    { id: 's-2024', year: 2024 },
    { id: 's-2025', year: 2025 },
    { id: 's-2026', year: 2026 },
  ]
  return {
    seasons,
    getSeasons: vi.fn(async () => seasons),
    getCategories: vi.fn(async (_env: unknown, seasonId: string) => [
      { id: `other-${seasonId}`, name: 'Moto2' },
      { id: `gp-${seasonId}`, name: 'MotoGP' },
    ]),
    getEvents: vi.fn(async (_env: unknown, seasonId: string) => [
      { id: `past-${seasonId}`, name: 'Past GP', dateStart: '2020-01-01T00:00:00Z' },
      { id: `next-${seasonId}`, name: 'Next GP', dateStart: '2026-07-01T00:00:00Z' },
    ]),
  }
})

vi.mock('../api/results.js', () => ({
  getSeasons: api.getSeasons,
  getCategories: api.getCategories,
  getEvents: api.getEvents,
}))

import { normalizeEventName, pickNextEvent, resolveTargets, type EventRef } from './targets.js'

const ev = (id: string, name: string, dateStart: string): EventRef => ({
  id, name, dateStart, seasonId: 's1',
})

describe('normalizeEventName', () => {
  it('小文字化・記号除去・空白正規化する', () => {
    expect(normalizeEventName('  Grand Prix of Japan!  ')).toBe('grand prix of japan')
  })
})

describe('pickNextEvent', () => {
  it('未来イベントのうち最も近いものを選ぶ', () => {
    const events = [
      ev('past', 'Past GP', '2020-01-01T00:00:00Z'),
      ev('later', 'Later GP', '2026-06-01T00:00:00Z'),
      ev('next', 'Next GP', '2026-05-01T00:00:00Z'),
    ]
    expect(pickNextEvent(events, new Date('2026-01-01T00:00:00Z').getTime())?.id).toBe('next')
  })
  it('未来が無ければ最新の過去イベントを選ぶ', () => {
    const events = [
      ev('old', 'Old GP', '2024-01-01T00:00:00Z'),
      ev('new', 'New GP', '2025-01-01T00:00:00Z'),
    ]
    expect(pickNextEvent(events, new Date('2026-01-01T00:00:00Z').getTime())?.id).toBe('new')
  })
})

describe('resolveTargets', () => {
  it('API から現在・カテゴリ・イベント・過去3年を解決する', async () => {
    const env = { DB: {}, CACHE: {} } as unknown as Env
    const now = new Date('2026-06-01T00:00:00Z').getTime()

    const targets = await resolveTargets(env, now)

    expect(targets.current).toEqual({ id: 's-2026', year: 2026 })
    expect(targets.category.id).toBe('gp-s-2026')
    expect(targets.category.name).toBe('MotoGP')
    expect(targets.events.map((e) => e.id)).toEqual(['past-s-2026', 'next-s-2026'])
    expect(targets.nextEvent.id).toBe('next-s-2026')
    expect(targets.past.map((p) => p.year)).toEqual([2023, 2024, 2025])
    expect(targets.past[0].season?.id).toBe('s-2023')
    expect(targets.past[0].category?.name).toBe('MotoGP')
    expect(targets.past[0].events.length).toBe(2)
  })
})
