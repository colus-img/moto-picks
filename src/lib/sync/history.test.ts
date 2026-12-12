import { describe, expect, it, vi } from 'vitest'
import type { Env } from '../../index.js'
import { matchPastEvent, syncHistory, type EventRef } from './history.js'
import { getClassification, getSessions } from '../api/results.js'
import { seasons, events, sessions, riders, raceResults } from '../../../db/schema.js'

const dbMock = vi.hoisted(() => {
  const valuesRows: unknown[] = []
  return {
    valuesRows,
    insert: vi.fn(() => ({
      values: vi.fn((row: unknown) => {
        valuesRows.push(row)
        return {
          onConflictDoUpdate: vi.fn(async () => undefined),
          onConflictDoNothing: vi.fn(async () => undefined),
        }
      }),
    })),
    select: vi.fn(() => ({
      from: vi.fn(() => ({
        where: vi.fn(() => ({
          get: vi.fn(async () => undefined),
        })),
      })),
    })),
  }
})

vi.mock('../../../db/client.js', () => ({ getDb: () => dbMock }))
vi.mock('../api/results.js', () => ({
  getSeasons: vi.fn(async () => []),
  getCategories: vi.fn(async () => []),
  getEvents: vi.fn(async () => []),
  getSessions: vi.fn(async () => [{ id: 'session-1', dateStart: '2025-05-01T12:00:00Z' }]),
  getClassification: vi.fn(async () => [
    { position: 1, rider: { id: 'rider-1', name: 'Rider A', number: 93 }, points: 25 },
  ]),
}))

const ev = (id: string, name: string): EventRef => ({ id, name, seasonId: 's1', dateStart: '' })

describe('matchPastEvent', () => {
  it('正規化後の完全一致で選ぶ', () => {
    const events = [ev('other', 'Grand Prix of Spain'), ev('target', 'Grand Prix of Japan!')]
    expect(matchPastEvent(events, 'Grand Prix of Japan')?.id).toBe('target')
  })
  it('完全一致が無ければトークン包含で選ぶ', () => {
    const events = [ev('other', 'Grand Prix of Spain'), ev('target', 'Japan GP 2025')]
    expect(matchPastEvent(events, 'Grand Prix of Japan')?.id).toBe('target')
  })
  it('該当なしは undefined', () => {
    expect(matchPastEvent([ev('other', 'Spain GP')], 'Japan GP')).toBeUndefined()
  })
})

const targets = {
  current: { id: 's-now', year: 2026 },
  category: { id: 'cat', name: 'MotoGP' },
  events: [],
  nextEvent: {
    id: 'e-now', seasonId: 's-now', name: 'Grand Prix of Japan', dateStart: '2026-05-01T00:00:00Z',
  },
  past: [{
    year: 2025,
    season: { id: 's-2025', year: 2025 },
    category: { id: 'cat-2025', name: 'MotoGP' },
    events: [{
      id: 'e-2025', seasonId: 's-2025', name: 'Grand Prix of Japan', dateStart: '2025-05-01T00:00:00Z',
    }],
  }],
}

describe('syncHistory', () => {
  it('KV フラグがある年は API を呼ばずにスキップする', async () => {
    const get = vi.fn(async () => 'done')
    const put = vi.fn(async () => undefined)
    const env = { CACHE: { get, put }, DB: {} } as unknown as Env
    vi.mocked(getSessions).mockClear()
    vi.mocked(getClassification).mockClear()

    const summary = await syncHistory(env, targets)

    expect(summary).toEqual([{ step: 'history', ok: 0, failed: 0 }])
    expect(get).toHaveBeenCalledWith('motogp:history:2025')
    expect(put).not.toHaveBeenCalled()
    expect(getSessions).not.toHaveBeenCalled()
    expect(getClassification).not.toHaveBeenCalled()
  })

  it('初回は D1 に全テーブル保存し KV フラグを立てる', async () => {
    const get = vi.fn(async () => null)
    const put = vi.fn(async () => undefined)
    const env = { CACHE: { get, put }, DB: {} } as unknown as Env
    vi.mocked(getSessions).mockClear()
    vi.mocked(getClassification).mockClear()
    dbMock.insert.mockClear()
    dbMock.valuesRows.length = 0

    const summary = await syncHistory(env, targets)

    expect(summary).toEqual([{ step: 'history', ok: 1, failed: 0 }])
    expect(dbMock.insert).toHaveBeenCalledWith(seasons)
    expect(dbMock.insert).toHaveBeenCalledWith(events)
    expect(dbMock.insert).toHaveBeenCalledWith(sessions)
    expect(dbMock.insert).toHaveBeenCalledWith(riders)
    expect(dbMock.insert).toHaveBeenCalledWith(raceResults)
    const rows = dbMock.valuesRows as Record<string, unknown>[]
    expect(rows.find((r) => 'position' in r)).toMatchObject({ position: 1, awardedPoints: 25 })
    expect(rows.find((r) => 'kind' in r)).toMatchObject({ kind: 'other' })
    expect(put).toHaveBeenCalledTimes(1)
    expect(put).toHaveBeenCalledWith('motogp:history:2025', expect.any(String))
  })

  it('失敗時にエラー詳細をサマリに含める', async () => {
    const get = vi.fn(async () => null)
    const put = vi.fn(async () => undefined)
    const env = { CACHE: { get, put }, DB: {} } as unknown as Env
    vi.mocked(getClassification).mockRejectedValueOnce(new Error('upstream 403'))
    const summary = await syncHistory(env, targets)
    expect(summary[0].error).toContain('upstream 403')
  })

  it('保存結果が無い年は KV フラグを立てず失敗扱いにする', async () => {
    const get = vi.fn(async () => null)
    const put = vi.fn(async () => undefined)
    const env = { CACHE: { get, put }, DB: {} } as unknown as Env
    vi.mocked(getSessions).mockResolvedValueOnce([])
    vi.mocked(getClassification).mockClear()

    const summary = await syncHistory(env, targets)

    expect(summary[0].failed).toBeGreaterThanOrEqual(1)
    expect(put).not.toHaveBeenCalled()
  })
})
