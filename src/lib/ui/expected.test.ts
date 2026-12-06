import { describe, expect, it } from 'vitest'
import { expectedPoints } from './expected.js'

describe('expectedPoints', () => {
  it('現在順位から見込み点を計算する', () => {
    const picks = [
      { position: 1 as const, riderId: 'a' },
      { position: 2 as const, riderId: 'b' },
      { position: 3 as const, riderId: 'c' },
    ]
    const standings = [
      { position: 1, riderId: 'a' }, { position: 2, riderId: 'b' }, { position: 3, riderId: 'c' },
    ]
    expect(expectedPoints('race', picks, standings)).toEqual({ points: 122, hitCount: 3 })
  })
})
