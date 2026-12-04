import { describe, expect, it, vi } from 'vitest'
import { claimOtp, issueOtp } from './otp.js'

const rows = [{ userId: 'u1', codeHash: '', expiresAt: 0, usedAt: null }]
const db = {
  insert: vi.fn(() => ({ values: vi.fn(async () => undefined) })),
  select: vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(async () => rows) })) })),
  update: vi.fn(() => ({ set: vi.fn(() => ({ where: vi.fn(async () => undefined) })) })),
}

describe('otp', () => {
  it('発行したコードで claim できる', async () => {
    const otp = await issueOtp(db as never, 'u1')
    rows[0].codeHash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(otp))
      .then((d) => Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, '0')).join(''))
    rows[0].expiresAt = Date.now() + 60000
    expect(await claimOtp(db as never, 'u1', otp)).toEqual({ userId: 'u1' })
  })
  it('誤ったコードは null', async () => {
    expect(await claimOtp(db as never, 'u1', '000000')).toBeNull()
  })
})
