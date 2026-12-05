import { describe, expect, it, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  getLiveTiming: vi.fn(async () => ({ head: {} })),
  resolveTargets: vi.fn(async () => ({
    current: { id: 'season-1', year: 2026 },
    category: { id: 'cat-1', name: 'MotoGP' },
    events: [],
    nextEvent: { id: 'event-next', seasonId: 'season-1', name: 'Next GP', dateStart: '2026-05-01' },
    past: [],
  })),
  finalizeSession: vi.fn(async () => ({ ok: true, points: 0 })),
  selectWhere: vi.fn(async () => []),
}))

vi.mock('../api/live.js', () => ({ getLiveTiming: mocks.getLiveTiming }))
vi.mock('../sync/targets.js', () => ({
  resolveTargets: mocks.resolveTargets,
  normalizeEventName: (name: string) => name.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim(),
}))
vi.mock('./finalize.js', () => ({ finalizeSession: mocks.finalizeSession }))
vi.mock('../../../db/client.js', () => ({
  getDb: () => ({ select: () => ({ from: () => ({ where: mocks.selectWhere }) }) }),
}))

import { detectFinished } from './detect.js'

const env = {
  DB: {},
  CACHE: { put: vi.fn(async () => {}), delete: vi.fn(async () => {}) },
} as unknown as import('../../index.js').Env

const finished = (event_tv_name: string, session_shortname = 'RAC') => ({
  head: { event_tv_name, session_shortname, session_status_id: 'F' },
})

describe('detectFinished', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getLiveTiming.mockResolvedValue(finished('Grand Prix of Spain') as never)
    mocks.resolveTargets.mockResolvedValue({
      current: { id: 'season-1', year: 2026 },
      category: { id: 'cat-1', name: 'MotoGP' },
      events: [{ id: 'event-1', seasonId: 'season-1', name: 'Grand Prix of Spain', dateStart: '2026-05-01' }],
      nextEvent: { id: 'event-next', seasonId: 'season-1', name: 'Next GP', dateStart: '2026-05-01' },
      past: [],
    } as never)
    mocks.selectWhere.mockResolvedValue([{ id: 's1', kind: 'race', resultFinalizedAt: null }] as never)
  })

  it('名前が一致しない場合は nextEvent にフォールバックせず何もしない', async () => {
    mocks.getLiveTiming.mockResolvedValue(finished('Unknown GP') as never)
    await detectFinished(env)
    expect(mocks.selectWhere).not.toHaveBeenCalled()
    expect(mocks.finalizeSession).not.toHaveBeenCalled()
  })

  it('完了したセッションを検出して finalize する', async () => {
    await detectFinished(env)
    expect(mocks.selectWhere).toHaveBeenCalled()
    expect(mocks.finalizeSession).toHaveBeenCalledWith(env, 's1', 2026)
    expect(env.CACHE.put).toHaveBeenCalled()
  })

  it('未完了ステータスでは finalize しない', async () => {
    mocks.getLiveTiming.mockResolvedValue({
      head: { event_tv_name: 'Grand Prix of Spain', session_shortname: 'RAC', session_status_id: 'I' },
    } as never)
    await detectFinished(env)
    expect(mocks.finalizeSession).not.toHaveBeenCalled()
  })
})
