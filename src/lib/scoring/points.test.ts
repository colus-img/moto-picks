import { describe, expect, it } from 'vitest'
import { basePoints, calculateScore, type Pick } from './points.js'

describe('basePoints', () => {
  it('sprint の境界値', () => {
    expect(basePoints('sprint', 1)).toBe(12)
    expect(basePoints('sprint', 9)).toBe(1)
    expect(basePoints('sprint', 10)).toBe(0)
  })
  it('race の境界値', () => {
    expect(basePoints('race', 1)).toBe(25)
    expect(basePoints('race', 15)).toBe(1)
    expect(basePoints('race', 16)).toBe(0)
  })
})

describe('calculateScore', () => {
  const picks: Pick[] = [
    { position: 1, riderId: 'a' },
    { position: 2, riderId: 'b' },
    { position: 3, riderId: 'c' },
  ]
  it('完全一致は 2 倍、それ以外は基本点', () => {
    const score = calculateScore('race', picks, [
      { position: 1, riderId: 'a' },
      { position: 3, riderId: 'b' },
      { position: 8, riderId: 'c' },
    ])
    expect(score).toEqual({ points: 50 + 16 + 8, hitCount: 1 })
  })
  it('結果に居ないライダーは 0 点', () => {
    expect(calculateScore('sprint', picks, [{ position: 1, riderId: 'a' }]))
      .toEqual({ points: 24, hitCount: 1 })
  })
})
