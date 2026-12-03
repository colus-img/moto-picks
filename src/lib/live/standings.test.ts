import { describe, expect, it } from 'vitest'
import fixture from '../../../tests/fixtures/livetiming.json'
import { liveTimingSchema } from '../api/schemas.js'
import { liveHeader, normalizeLiveTiming } from './standings.js'

const raw = liveTimingSchema.parse(fixture)

describe('normalizeLiveTiming', () => {
  it('pos 昇順でライダーを正規化する', () => {
    const list = normalizeLiveTiming(raw)
    expect(list.map((s) => s.position)).toEqual([1, 2])
    expect(list[0]).toMatchObject({
      riderId: '7646', number: '33', name: 'Brad BINDER', gap: '0.000', laps: 5,
    })
  })
  it('不正行を除外し、空入力は空配列', () => {
    expect(normalizeLiveTiming(liveTimingSchema.parse({ head: {}, rider: { 1: { pos: 0 } } }))).toEqual([])
    expect(normalizeLiveTiming(liveTimingSchema.parse({ head: {} }))).toEqual([])
  })
})

describe('liveHeader', () => {
  it('head と race をマップする', () => {
    expect(liveHeader(raw, '1')).toMatchObject({
      session: 'FP1', circuit: 'Autodromo Internazionale del Mugello', status: 'F', race: '1',
    })
  })
  it('入力なしは — を返す', () => {
    expect(liveHeader(undefined, '')).toEqual({ session: '—', circuit: '—', status: '—', date: '—', race: '' })
  })
})
