import { describe, expect, it } from 'vitest'
import { calculateDeadline } from './schedule.js'

describe('calculateDeadline', () => {
  it('sprint は FP1 開始前の締切を返す', () => {
    const fp1 = '2026-05-01T10:00:00Z'
    expect(calculateDeadline('sprint', fp1)).toBe('2026-05-01T10:00:00Z')
  })
  it('race は決勝開始直前（5分前）の締切を返す', () => {
    const raceStart = '2026-05-03T13:00:00Z'
    expect(calculateDeadline('race', raceStart)).toBe('2026-05-03T12:55:00Z')
  })
  it('other は null を返す', () => {
    expect(calculateDeadline('other', '2026-05-01T10:00:00Z')).toBeNull()
  })
})
