import { describe, expect, it } from 'vitest'
import fixture from '../../../tests/fixtures/livetiming.json'
import { liveTimingSchema } from './schemas.js'

describe('liveTimingSchema', () => {
  it('実 API 形式の fixture を検証できる', () => {
    expect(liveTimingSchema.safeParse(fixture).success).toBe(true)
  })
  it('rider が無いレスポンスも許容する', () => {
    expect(liveTimingSchema.safeParse({ head: {} }).success).toBe(true)
  })
})
