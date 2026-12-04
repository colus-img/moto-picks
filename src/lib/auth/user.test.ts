import { describe, expect, it, vi } from 'vitest'
import { ensureUser } from './user.js'

const db = {
  select: vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(() => ({ get: vi.fn(async () => undefined) })) })) })),
  insert: vi.fn(() => ({ values: vi.fn(async () => undefined) })),
}

describe('ensureUser', () => {
  it('セッションに userId が無ければ新規発行する', async () => {
    const result = await ensureUser(db as never, {})
    expect(result.id).toHaveLength(14)
    expect(result.username.length).toBeGreaterThan(0)
    expect(db.insert).toHaveBeenCalled()
  })
  it('既有ユーザーはそのまま返す', async () => {
    const existing = { id: 'abc', username: 'ライダー1', isAnonymous: true, consentedAt: null, createdAt: 1 }
    const localDb = {
      select: vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(() => ({ get: vi.fn(async () => existing) })) })) })),
      insert: vi.fn(),
    }
    const result = await ensureUser(localDb as never, { userId: 'abc' })
    expect(result).toEqual(existing)
    expect(localDb.insert).not.toHaveBeenCalled()
  })
})
