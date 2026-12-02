import { describe, expect, it, vi, beforeEach } from 'vitest'
import type { Env } from '../../index.js'

const mocks = vi.hoisted(() => {
  const upserted: Record<string, unknown>[] = []
  const existing: (Record<string, unknown> | undefined)[] = []
  const db = {
    select: () => ({ from: () => ({ where: () => ({ get: () => existing.shift() }) }) }),
    insert: () => ({
      values: (row: Record<string, unknown>) => ({
        onConflictDoUpdate: async () => { upserted.push(row) },
      }),
    }),
  }
  return {
    upserted,
    existing,
    getDb: vi.fn(() => db),
    getEntry: vi.fn(async () => [
      { id: 'r1', name: ' Rider One ', number: 1 },
      { id: 'r2', name: 'Rider Two', number: 2 },
    ]),
    getTeams: vi.fn(async () => [{ id: 't1', name: 'Team One' }]),
  }
})

vi.mock('../../../db/client.js', () => ({ getDb: mocks.getDb }))
vi.mock('../api/broadcast.js', () => ({
  getRiders: vi.fn(),
  getEntry: mocks.getEntry,
  getTeams: mocks.getTeams,
}))

import { syncRiders } from './riders.js'

const env = { DB: {} as Env['DB'], CACHE: {} as Env['CACHE'] } as Env

describe('syncRiders', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.upserted.length = 0
    mocks.existing.length = 0
  })

  it('isOverridden の行はスキップし、それ以外を upsert する', async () => {
    mocks.existing.push({ id: 'r1', isOverridden: true }, undefined)
    const summary = await syncRiders(env, 'event-1', 'cat-1', 2026)
    const riderRows = mocks.upserted.filter((r) => 'number' in r)
    expect(riderRows.some((r) => r.id === 'r1')).toBe(false)
    expect(riderRows.find((r) => r.id === 'r2')?.name).toBe('Rider Two')
    expect(summary).toContainEqual({ step: 'riders', ok: 1, failed: 0 })
  })
})
