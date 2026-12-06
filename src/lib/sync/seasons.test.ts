import { describe, expect, it, vi } from 'vitest'
import type { Env } from '../../index.js'

const mocks = vi.hoisted(() => {
  const insertedRows: Record<string, unknown>[] = []
  const db = {
    select: () => ({ from: () => ({ where: () => ({ get: async () => undefined }) }) }),
    insert: () => ({
      values: (row: Record<string, unknown>) => ({
        onConflictDoUpdate: async () => { insertedRows.push(row) },
      }),
    }),
  }
  return {
    insertedRows,
    getDb: vi.fn(() => db),
    getSeasons: vi.fn(async () => [{ id: 'season-1', year: 2026 }]),
    getCategories: vi.fn(async () => [{ id: 'cat-1', name: 'MotoGP' }]),
    getEvents: vi.fn(async () => [{ id: 'event-1', name: 'GP', dateStart: '2026-05-01T09:00:00Z' }]),
    getSessions: vi.fn(async () => [
      { id: 'fp1', shortname: 'FP1', type: 'Practice', dateStart: '2026-05-01T10:00:00Z' },
      { id: 'sprint', shortname: 'Sprint', type: 'Sprint', dateStart: '2026-05-01T15:00:00Z' },
      { id: 'race', shortname: 'Race', type: 'Race', dateStart: '2026-05-03T13:00:00Z' },
    ]),
  }
})

vi.mock('../../../db/client.js', () => ({ getDb: mocks.getDb }))
vi.mock('../api/results.js', () => ({
  getSeasons: mocks.getSeasons,
  getCategories: mocks.getCategories,
  getEvents: mocks.getEvents,
  getSessions: mocks.getSessions,
}))

import { fp1Start, syncSchedule } from './seasons.js'

const env = { DB: {} as Env['DB'], CACHE: {} as Env['CACHE'] } as Env

const targets = {
  current: { id: 'season-1', year: 2026 },
  category: { id: 'cat-1', name: 'MotoGP' },
  events: [{ id: 'event-1', seasonId: 'season-1', name: 'GP', dateStart: '2026-05-01T09:00:00Z' }],
  nextEvent: { id: 'event-1', seasonId: 'season-1', name: 'GP', dateStart: '2026-05-01T09:00:00Z' },
  past: [],
}

describe('fp1Start', () => {
  it('FP1 / Practice 1 を大小文字無視で探す', () => {
    expect(fp1Start([
      { id: 'sprint', shortname: 'Sprint', dateStart: '2026-05-01T15:00:00Z' },
      { id: 'fp1', shortname: 'practice 1', dateStart: '2026-05-01T10:00:00Z' },
    ])).toBe('2026-05-01T10:00:00Z')
  })

  it('FP1 が無ければ undefined', () => {
    expect(fp1Start([{ id: 'race', shortname: 'Race', dateStart: '2026-05-03T13:00:00Z' }]))
      .toBeUndefined()
  })
})

describe('syncSchedule', () => {
  it('sprint の締切は FP1 開始、race は自身の開始 5 分前', async () => {
    mocks.insertedRows.length = 0
    await syncSchedule(env, targets)
    const rows = mocks.insertedRows.filter((r) => 'deadlineAt' in r)
    expect(rows.find((r) => r.kind === 'sprint')?.deadlineAt).toBe('2026-05-01T10:00:00Z')
    expect(rows.find((r) => r.kind === 'race')?.deadlineAt).toBe('2026-05-03T12:55:00Z')
  })

  it('targets を渡した場合 API を再取得しない', async () => {
    vi.clearAllMocks()
    mocks.insertedRows.length = 0
    const summary = await syncSchedule(env, targets)
    expect(mocks.getSeasons).not.toHaveBeenCalled()
    expect(mocks.getCategories).not.toHaveBeenCalled()
    expect(mocks.getEvents).not.toHaveBeenCalled()
    expect(mocks.getSessions).toHaveBeenCalledTimes(1)
    expect(mocks.getSessions).toHaveBeenCalledWith(env, 'event-1', 'cat-1')
    expect(summary).toEqual([
      { step: 'seasons', ok: 1, failed: 0 },
      { step: 'categories', ok: 1, failed: 0 },
      { step: 'events', ok: 1, failed: 0 },
      { step: 'sessions', ok: 3, failed: 0 },
    ])
    expect(mocks.insertedRows).toContainEqual({ id: 'event-1', seasonId: 'season-1', name: 'GP', startDate: '2026-05-01T09:00:00Z' })
  })

  it('targets が無ければ API を取得せず失敗を返す', async () => {
    vi.clearAllMocks()
    const summary = await syncSchedule(env)
    expect(mocks.getSeasons).not.toHaveBeenCalled()
    expect(mocks.getCategories).not.toHaveBeenCalled()
    expect(mocks.getEvents).not.toHaveBeenCalled()
    expect(mocks.getSessions).not.toHaveBeenCalled()
    expect(summary).toEqual([{ step: 'schedule', ok: 0, failed: 1, error: 'Error: targets required' }])
  })
})
