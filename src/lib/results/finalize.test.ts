import { describe, expect, it, vi, beforeEach } from 'vitest'

const dbMock = vi.hoisted(() => {
  const chain = () => {
    const c = {
      from: vi.fn(() => c),
      values: vi.fn(() => c),
      onConflictDoUpdate: vi.fn(async () => undefined),
      onConflictDoNothing: vi.fn(async () => undefined),
      where: vi.fn(() => c),
      get: vi.fn(async () => undefined),
      then: (resolve: (value: unknown) => unknown) => Promise.resolve([]).then(resolve),
      set: vi.fn(() => c),
    }
    return c
  }
  return {
    insert: vi.fn(() => chain()),
    select: vi.fn(() => chain()),
    update: vi.fn(() => chain()),
    chain,
  }
})

vi.mock('../../../db/client.js', () => ({ getDb: () => dbMock }))
vi.mock('../api/results.js', () => ({
  getClassification: vi.fn(async () => [
    { position: 1, rider: { id: 'r1', name: 'A', number: 1 }, points: 25 },
    { position: 2, rider: { id: 'r2', name: 'B', number: 2 }, points: 20 },
  ]),
}))

import { getClassification } from '../api/results.js'
import { finalizeSession } from './finalize.js'

const env = {
  DB: {},
  CACHE: { get: vi.fn(async () => null), put: vi.fn(async () => {}), delete: vi.fn(async () => {}) },
} as never

describe('finalizeSession', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getClassification).mockResolvedValue([
      { position: 1, rider: { id: 'r1', name: 'A', number: 1 }, points: 25 },
      { position: 2, rider: { id: 'r2', name: 'B', number: 2 }, points: 20 },
    ] as never)
  })

  it('冪等に実行でき、得点は二重計上されない', async () => {
    const a = await finalizeSession(env, 's1', 2026)
    const b = await finalizeSession(env, 's1', 2026)
    expect(a.ok).toBe(true)
    expect(b.ok).toBe(true)
    expect(a.points).toBe(b.points)
    expect(dbMock.insert).toHaveBeenCalled()
  })

  it('結果が空の場合は採点せず失敗を返す', async () => {
    vi.mocked(getClassification).mockResolvedValue([] as never)
    const result = await finalizeSession(env, 's1', 2026)
    expect(result).toEqual({ ok: false, points: 0 })
    expect(dbMock.insert).not.toHaveBeenCalled()
  })

  function setupPrediction(kind: string) {
    const sessionChain = dbMock.chain()
    sessionChain.get.mockResolvedValue({ kind } as never)
    const predChain = dbMock.chain()
    predChain.then = (resolve: (value: unknown) => unknown) => Promise.resolve([
      { userId: 'u1', firstRiderId: 'r1', secondRiderId: 'r2', thirdRiderId: 'r3' },
    ]).then(resolve)
    const chains = [sessionChain, predChain]
    let index = 0
    dbMock.select.mockReset().mockImplementation(() => chains[index++] ?? dbMock.chain())
  }

  function scoreOfLastPredictionUpsert(): number {
    const calls = dbMock.insert.mock.results
    for (let i = calls.length - 1; i >= 0; i--) {
      const values = calls[i].value?.values
      if (values?.mock?.calls?.[0]?.[0]?.points !== undefined) return values.mock.calls[0][0].points
    }
    throw new Error('no prediction score upsert')
  }

  it('sessions.kind に応じて sprint の配点を使う', async () => {
    setupPrediction('sprint')
    const result = await finalizeSession(env, 's1', 2026)
    expect(result.ok).toBe(true)
    expect(scoreOfLastPredictionUpsert()).toBe(42)
  })

  it('race セッションでは race の配点を使う', async () => {
    setupPrediction('race')
    await finalizeSession(env, 's1', 2026)
    expect(scoreOfLastPredictionUpsert()).toBe(90)
  })

  it('race_results の awardedPoints は API points ではなく kind 配点と一致する', async () => {
    vi.mocked(getClassification).mockResolvedValue([
      { position: 1, rider: { id: 'r1', name: 'A', number: 1 }, points: 999 },
      { position: 2, rider: { id: 'r2', name: 'B', number: 2 }, points: 888 },
    ] as never)
    setupPrediction('race')
    await finalizeSession(env, 's1', 2026)
    const raceRowCalls: Array<{ basePoints: number; awardedPoints: number }> = []
    for (const result of dbMock.insert.mock.results) {
      const calls = result.value?.values?.mock?.calls ?? []
      for (const [row] of calls) {
        if (row && 'basePoints' in row) raceRowCalls.push(row)
      }
    }
    expect(raceRowCalls).toEqual([
      { sessionId: 's1', riderId: 'r1', position: 1, basePoints: 25, bonus: 0, awardedPoints: 50 },
      { sessionId: 's1', riderId: 'r2', position: 2, basePoints: 20, bonus: 0, awardedPoints: 40 },
    ])
    expect(scoreOfLastPredictionUpsert()).toBe(90)
  })
})
