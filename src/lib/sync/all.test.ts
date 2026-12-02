import { describe, expect, it, vi, beforeEach } from 'vitest'
import type { Env } from '../../index.js'

const mocks = vi.hoisted(() => ({
  schedule: vi.fn(async () => [{ step: 'seasons', ok: 1, failed: 0 }]),
  riders: vi.fn(async () => [{ step: 'riders', ok: 1, failed: 0 }]),
  history: vi.fn(async () => [{ step: 'history', ok: 1, failed: 0 }]),
}))

vi.mock('./seasons.js', () => ({ syncSchedule: mocks.schedule }))
vi.mock('./riders.js', () => ({ syncRiders: mocks.riders }))
vi.mock('./history.js', () => ({ syncHistory: mocks.history }))

import { syncAll } from './all.js'

const env = { DB: {} as Env['DB'], CACHE: {} as Env['CACHE'] } as Env

describe('syncAll', () => {
  beforeEach(() => vi.clearAllMocks())

  it('空 ID の riders/history はスキップしつつ順に進む', async () => {
    const summary = await syncAll(env)
    expect(summary.map((s) => s.step)).toEqual(['seasons', 'riders', 'history'])
    expect(summary[1]).toEqual({ step: 'riders', ok: 0, failed: 0, error: 'skipped: no event/category id' })
    expect(summary[2]).toEqual({ step: 'history', ok: 0, failed: 0, error: 'skipped: no event/category id' })
    expect(mocks.schedule).toHaveBeenCalledTimes(1)
    expect(mocks.riders).not.toHaveBeenCalled()
    expect(mocks.history).not.toHaveBeenCalled()
  })

  it('ステップが失敗しても次のステップへ進む', async () => {
    mocks.schedule.mockRejectedValueOnce(new Error('boom'))
    const summary = await syncAll(env)
    expect(summary[0]).toEqual({ step: 'seasons', ok: 0, failed: 1, error: 'Error: boom' })
    expect(summary[1].step).toBe('riders')
    expect(summary[2].step).toBe('history')
  })
})
