import { describe, expect, it, vi } from 'vitest'
import type { Env } from '../../index.js'

const mocks = vi.hoisted(() => {
  const insertedRows: Record<string, unknown>[] = []
  const db = {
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
    await syncSchedule(env)
    const rows = mocks.insertedRows.filter((r) => 'deadlineAt' in r)
    expect(rows.find((r) => r.kind === 'sprint')?.deadlineAt).toBe('2026-05-01T10:00:00Z')
    expect(rows.find((r) => r.kind === 'race')?.deadlineAt).toBe('2026-05-03T12:55:00Z')
  })
})
