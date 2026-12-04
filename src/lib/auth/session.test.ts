import { describe, expect, it } from 'vitest'
import { hashIp } from './session.js'

describe('hashIp', () => {
  it('IP を稳定したハッシュに変換する', () => {
    const a = hashIp('203.0.113.1')
    expect(a).toBe(hashIp('203.0.113.1'))
    expect(a).not.toBe(hashIp('203.0.113.2'))
    expect(a).toHaveLength(64)
  })
})
