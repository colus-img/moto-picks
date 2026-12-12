import { describe, expect, it } from 'vitest'
import { eventArraySchema, sessionArraySchema, riderArraySchema } from './schemas.js'
import { normalizeSessionKind } from './normalize.js'
import { fp1Start } from '../sync/seasons.js'

describe('upstream API field drift', () => {
  it('events の date_start を dateStart として読む', () => {
    const parsed = eventArraySchema.parse([{ id: 'e1', name: 'GP', date_start: '2026-05-01' }])
    expect(parsed[0].dateStart).toBe('2026-05-01')
  })

  it('sessions の date を dateStart として読み、短縮名を作る', () => {
    const parsed = sessionArraySchema.parse([
      { id: 'fp1', type: 'FP', number: 1, date: '2026-05-01T10:00:00Z' },
      { id: 'sprint', type: 'SPR', date: '2026-05-01T15:00:00Z' },
      { id: 'race', type: 'RAC', date: '2026-05-03T13:00:00Z' },
    ])
    expect(parsed.map((s) => s.dateStart)).toEqual([
      '2026-05-01T10:00:00Z', '2026-05-01T15:00:00Z', '2026-05-03T13:00:00Z',
    ])
    expect(parsed.map((s) => s.shortname)).toEqual(['FP1', 'SPR', 'RAC'])
  })

  it('riders の name と surname をフルネームにする', () => {
    const parsed = riderArraySchema.parse([{ id: 'r1', name: 'Marco', surname: 'Bezzecchi' }])
    expect(parsed[0].name).toBe('Marco Bezzecchi')
  })

  it('SPR / RAC をスプリント／決勝と判定する', () => {
    expect(normalizeSessionKind({ type: 'SPR' })).toBe('sprint')
    expect(normalizeSessionKind({ type: 'RAC' })).toBe('race')
  })

  it('FP + number 1 を FP1 開始として扱う', () => {
    expect(fp1Start([
      { id: 'fp1', type: 'FP', number: 1, dateStart: '2026-05-01T10:00:00Z' },
      { id: 'race', type: 'RAC', dateStart: '2026-05-03T13:00:00Z' },
    ])).toBe('2026-05-01T10:00:00Z')
  })
})
