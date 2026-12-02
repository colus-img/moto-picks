import { describe, expect, it, vi } from 'vitest'
import type { Env } from '../../index.js'

const mocks = vi.hoisted(() => ({
  schedule: vi.fn(async () => [{ step: 'schedule', ok: 1, failed: 0 }]),
  riders: vi.fn(async () => [{ step: 'riders', ok: 1, failed: 0 }]),
  history: vi.fn(async () => [{ step: 'history', ok: 1, failed: 0 }]),
}))

vi.mock('./seasons.js', () => ({ syncSchedule: mocks.schedule }))
vi.mock('./riders.js', () => ({ syncRiders: mocks.riders }))
vi.mock('./history.js', () => ({ syncHistory: mocks.history }))

import { syncAll } from './all.js'

const env = { DB: {} as Env['DB'], CACHE: {} as Env['CACHE'] } as Env

describe('syncAll', () => {
  it('全ステップを順に実行し、失敗しても次へ進む', async () => {
    mocks.riders.mockRejectedValueOnce(new Error('boom'))
    const summary = await syncAll(env)
    expect(summary.map((s) => s.step)).toEqual(['schedule', 'riders', 'history'])
    expect(summary[1]).toEqual({ step: 'riders', ok: 0, failed: 1, error: 'Error: boom' })
    expect(mocks.schedule).toHaveBeenCalledTimes(1)
    expect(mocks.riders).toHaveBeenCalledTimes(1)
    expect(mocks.history).toHaveBeenCalledTimes(1)
  })
})
