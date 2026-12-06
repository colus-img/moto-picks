import { describe, expect, it, vi } from 'vitest'

vi.mock('../db/client.js', () => ({
  getDb: () => ({
    select: () => ({
      from: () => ({
        where: () => ({ get: async () => undefined, all: async () => [] }),
        all: async () => [],
        orderBy: () => ({ limit: () => ({ all: async () => [], offset: async () => [] }), all: async () => [] }),
        limit: () => ({ all: async () => [], get: async () => undefined, offset: async () => [] }),
      }),
    }),
    insert: () => ({ values: () => ({ onConflictDoUpdate: async () => undefined, onConflictDoNothing: async () => undefined }) }),
    update: () => ({ set: () => ({ where: async () => undefined }) }),
    delete: () => ({ where: async () => undefined }),
  }),
}))
vi.mock('./lib/api/live.js', () => ({
  getLiveTiming: vi.fn(async () => { throw new Error('unavailable') }),
}))

import app from './index.js'
import type { Env } from './index.js'

const cache = { get: async () => null, put: async () => undefined, delete: async () => undefined }

describe('admin routes through real app', () => {
  it('AUTH_SECRET未設定でも /admin は拒否される', async () => {
    const env = { DB: {}, CACHE: cache } as unknown as Env
    const res = await app.request('/admin', {}, env)
    expect([401, 403]).toContain(res.status)
  })

  it('AUTH_SECRET設定時でも未ログインなら /admin と /admin/ は拒否される', async () => {
    const env = { DB: {}, CACHE: cache, AUTH_SECRET: 'test-secret-that-is-at-least-32-chars-long' } as unknown as Env
    expect([401, 403]).toContain((await app.request('/admin', {}, env)).status)
    expect([401, 403]).toContain((await app.request('/admin/', {}, env)).status)
  })

  it('未ログインでは /admin/sync も拒否される', async () => {
    const env = { DB: {}, CACHE: cache, AUTH_SECRET: 'test-secret-that-is-at-least-32-chars-long' } as unknown as Env
    const res = await app.request('/admin/sync', { method: 'POST' }, env)
    expect([401, 403]).toContain(res.status)
  })
})
