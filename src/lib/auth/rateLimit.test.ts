import { describe, expect, it } from 'vitest'
import { checkRate, recordFailure } from './rateLimit.js'

function env() {
  const store = new Map<string, string>()
  const ttls: Array<{ key: string; ttl: number }> = []
  return {
    CACHE: {
      get: async (k: string) => store.get(k) ?? null,
      put: async (k: string, v: string, opts?: { expirationTtl: number }) => {
        store.set(k, v)
        if (opts?.expirationTtl !== undefined) ttls.push({ key: k, ttl: opts.expirationTtl })
      },
    },
    ttls,
  }
}

describe('rateLimit', () => {
  it('5 回失敗するとロックされる', async () => {
    const e = env()
    for (let i = 0; i < 5; i++) await recordFailure(e as never, 'otp:ip:abc', 900, 900)
    expect(await checkRate(e as never, 'otp:ip:abc', 5, 900, 900)).toBe(false)
  })
  it('ロックが無ければ上限未満は許可', async () => {
    const e = env()
    for (let i = 0; i < 4; i++) await recordFailure(e as never, 'otp:id:u1', 120, 900)
    expect(await checkRate(e as never, 'otp:id:u1', 5, 120, 900)).toBe(true)
  })
  it('失敗カウンタの TTL に windowSec を使う', async () => {
    const e = env()
    await recordFailure(e as never, 'otp:id:u1', 123, 900)
    expect(e.ttls).toEqual([{ key: 'otp:id:u1', ttl: 123 }])
  })
})
