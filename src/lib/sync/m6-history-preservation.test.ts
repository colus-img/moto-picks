import { describe, expect, it, vi } from 'vitest'
import type { Env } from '../../index.js'

const mocks = vi.hoisted(() => {
  const insertedTables: string[] = []
  const db = {
    select: () => ({
      from: () => ({
        where: () => ({ get: async () => ({ isOverridden: true }) }),
      }),
    }),
    insert: (table: Record<symbol, unknown>) => ({
      values: () => ({
        onConflictDoUpdate: async () => { insertedTables.push(String(table[Symbol.for('drizzle:Name')])) },
        onConflictDoNothing: async () => { insertedTables.push(String(table[Symbol.for('drizzle:Name')])) },
      }),
    }),
  }
  return { insertedTables, getDb: vi.fn(() => db) }
})

vi.mock('../../../db/client.js', () => ({ getDb: mocks.getDb }))
vi.mock('../api/results.js', () => ({
  getSessions: vi.fn(async () => [{ id: 'session-1', dateStart: '2025-05-03T13:00:00Z' }]),
  getClassification: vi.fn(async () => []),
}))

import { syncHistory } from './history.js'

describe('syncHistory override preservation', () => {
  it('is_overridden の season/event/session を保存しない', async () => {
    mocks.insertedTables.length = 0
    const env = { CACHE: { get: async () => null, put: async () => undefined }, DB: {} } as unknown as Env
    const targets = {
      current: { id: 's-now', year: 2026 },
      category: { id: 'cat', name: 'MotoGP' },
      events: [],
      nextEvent: { id: 'e-now', seasonId: 's-now', name: 'Grand Prix of Japan', dateStart: '2026-05-01T00:00:00Z' },
      past: [{
        year: 2025,
        season: { id: 's-2025', year: 2025 },
        category: { id: 'cat-2025', name: 'MotoGP' },
        events: [{ id: 'e-2025', seasonId: 's-2025', name: 'Grand Prix of Japan', dateStart: '2025-05-01T00:00:00Z' }],
      }],
    }
    await syncHistory(env, targets as never)
    expect(mocks.insertedTables).not.toContain('seasons')
    expect(mocks.insertedTables).not.toContain('events')
    expect(mocks.insertedTables).not.toContain('sessions')
  })
})
