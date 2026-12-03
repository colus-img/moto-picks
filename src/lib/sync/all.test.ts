import { describe, expect, it, vi, beforeEach } from 'vitest'
import type { Env } from '../../index.js'
import type { SyncTargets } from './targets.js'

const targets: SyncTargets = {
  current: { id: 'season-1', year: 2026 },
  category: { id: 'cat-1', name: 'MotoGP' },
  events: [{ id: 'event-1', seasonId: 'season-1', name: 'GP', dateStart: '2026-05-01T00:00:00Z' }],
  nextEvent: { id: 'event-1', seasonId: 'season-1', name: 'GP', dateStart: '2026-05-01T00:00:00Z' },
  past: [],
}

const mocks = vi.hoisted(() => ({
  resolveTargets: vi.fn(async () => targets),
  schedule: vi.fn(async () => [{ step: 'seasons', ok: 1, failed: 0 }]),
  riders: vi.fn(async () => [{ step: 'riders', ok: 1, failed: 0 }]),
  history: vi.fn(async () => [{ step: 'history', ok: 1, failed: 0 }]),
}))

vi.mock('./targets.js', () => ({ resolveTargets: mocks.resolveTargets }))
vi.mock('./seasons.js', () => ({ syncSchedule: mocks.schedule }))
vi.mock('./riders.js', () => ({ syncRiders: mocks.riders }))
vi.mock('./history.js', () => ({ syncHistory: mocks.history }))

import { syncAll } from './all.js'

const env = { DB: {} as Env['DB'], CACHE: {} as Env['CACHE'] } as Env

describe('syncAll', () => {
  beforeEach(() => vi.clearAllMocks())

  it('実 ID を渡して順に実行する', async () => {
    const summary = await syncAll(env)
    expect(summary.map((s) => s.step)).toEqual(['seasons', 'riders', 'history'])
    expect(mocks.schedule).toHaveBeenCalledWith(env, targets)
    expect(mocks.riders).toHaveBeenCalledWith(env, 'event-1', 'cat-1', 2026)
    expect(mocks.history).toHaveBeenCalledWith(env, targets)
  })

  it('1 ステップが失敗しても後続ステップを実行する', async () => {
    mocks.schedule.mockRejectedValueOnce(new Error('boom'))

    const summary = await syncAll(env)

    expect(summary.map((s) => s.step)).toEqual(['seasons', 'riders', 'history'])
    expect(summary[0]).toMatchObject({ ok: 0, failed: 1 })
    expect(mocks.riders).toHaveBeenCalled()
    expect(mocks.history).toHaveBeenCalled()
  })

  it('targets 解決失敗時は後続を実行しない', async () => {
    mocks.resolveTargets.mockRejectedValueOnce(new Error('boom'))
    const summary = await syncAll(env)
    expect(summary).toEqual([{ step: 'targets', ok: 0, failed: 1, error: 'Error: boom' }])
    expect(mocks.schedule).not.toHaveBeenCalled()
  })
})
