import { describe, expect, it } from 'vitest'
import { checkRate, recordFailure } from './rateLimit.js'

function env() {
  const store = new Map<string, string>()
  return {
    CACHE: {
      get: async (k: string) => store.get(k) ?? null,
      put: async (k: string, v: string) => { store.set(k, v) },
    },
  } as never
}

describe('rateLimit', () => {
  it('5 回失敗するとロックされる', async () => {
    const e = env()
    for (let i = 0; i < 5; i++) await recordFailure(e, 'otp:ip:abc', 900)
    expect(await checkRate(e, 'otp:ip:abc', 5, 900, 900)).toBe(false)
  })
  it('ロックが無ければ上限未満は許可', async () => {
    const e = env()
    for (let i = 0; i < 4; i++) await recordFailure(e, 'otp:id:u1', 900)
    expect(await checkRate(e, 'otp:id:u1', 5, 900, 900)).toBe(true)
  })
})
