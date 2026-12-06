import { describe, expect, it, vi } from 'vitest'
import type { Env } from '../../index.js'

const mocks = vi.hoisted(() => {
  const insertedRows: Record<string, unknown>[] = []
  const conflictSets: Record<string, unknown>[] = []
  let sessionSelects = 0
  const db = {
    select: () => ({
      from: (table: Record<symbol, unknown>) => {
        const name = String(table[Symbol.for('drizzle:Name')] ?? '')
        return {
          where: () => ({
            get: async () => {
              if (name === 'seasons') return { id: 'season-1', year: 1999, isOverridden: true }
              if (name === 'sessions') {
                sessionSelects++
                return sessionSelects === 3 ? { id: 'race', isOverridden: true } : undefined
              }
              return undefined
            },
          }),
        }
      },
    }),
    insert: () => ({
      values: (row: Record<string, unknown>) => ({
        onConflictDoUpdate: async (config?: { set?: Record<string, unknown> }) => { insertedRows.push(row); if (config?.set) conflictSets.push(config.set) },
        onConflictDoNothing: async () => { insertedRows.push(row) },
      }),
    }),
  }
  return { insertedRows, conflictSets, getDb: vi.fn(() => db) }
})

vi.mock('../../../db/client.js', () => ({ getDb: mocks.getDb }))
vi.mock('../api/results.js', () => ({
  getSessions: vi.fn(async () => [
    { id: 'fp1', shortname: 'FP1', type: 'Practice', dateStart: '2026-05-01T10:00:00Z' },
    { id: 'sprint', shortname: 'Sprint', type: 'Sprint', dateStart: '2026-05-01T15:00:00Z' },
    { id: 'race', shortname: 'Race', type: 'Race', dateStart: '2026-05-03T13:00:00Z' },
  ]),
}))

import { syncSchedule } from './seasons.js'

const env = { DB: {} as Env['DB'], CACHE: {} as Env['CACHE'] } as Env
const targets = {
  current: { id: 'season-1', year: 2026 },
  category: { id: 'cat-1', name: 'MotoGP' },
  events: [{ id: 'event-1', seasonId: 'season-1', name: 'GP', dateStart: '2026-05-01T09:00:00Z' }],
  nextEvent: { id: 'event-1', seasonId: 'season-1', name: 'GP', dateStart: '2026-05-01T09:00:00Z' },
  past: [],
}

describe('syncSchedule override preservation', () => {
  it('is_overridden の season/session は上書きせず、通常行は保存する', async () => {
    mocks.insertedRows.length = 0
    await syncSchedule(env, targets)
    const seasonRows = mocks.insertedRows.filter((r) => r.id === 'season-1')
    const sessionRows = mocks.insertedRows.filter((r) => 'deadlineAt' in r)
    expect(seasonRows).toHaveLength(0)
    expect(sessionRows.map((r) => r.id)).toEqual(expect.arrayContaining(['fp1', 'sprint']))
    expect(sessionRows.map((r) => r.id)).not.toContain('race')
    for (const set of mocks.conflictSets) {
      expect(set).not.toHaveProperty('circuitId')
    }
  })
})
