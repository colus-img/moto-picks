import { describe, expect, it, vi } from 'vitest'

vi.mock('../db/client.js', () => ({
  getDb: () => ({
    select: () => ({
      from: () => ({
        where: () => ({
          get: async () => undefined,
          all: async () => [],
        }),
        all: async () => [],
        innerJoin: () => ({
          where: () => ({ all: async () => [] }),
          orderBy: () => ({ limit: () => ({ offset: async () => [] }), all: async () => [] }),
        }),
        orderBy: () => ({ limit: () => ({ all: async () => [], offset: async () => [] }), all: async () => [] }),
        limit: () => ({ all: async () => [], get: async () => undefined, offset: async () => [] }),
      }),
    }),
    insert: () => ({ values: () => ({ onConflictDoUpdate: async () => undefined, onConflictDoNothing: async () => undefined }) }),
    update: () => ({ set: () => ({ where: async () => undefined }) }),
  }),
}))
vi.mock('./lib/api/live.js', () => ({
  getLiveTiming: vi.fn(async () => { throw new Error('unavailable') }),
}))

import app from './index.js'
import type { Env } from './index.js'

const env = {
  DB: {},
  CACHE: { get: async () => null, put: async () => undefined },
  AUTH_SECRET: 'test-secret-that-is-at-least-32-chars-long',
} as unknown as Env

describe('mounted routes (index smoke)', () => {
  it('GET /api/me は 404 ではなく 401（マウント済み）', async () => {
    const res = await app.request('/api/me', {}, env)
    expect(res.status).toBe(401)
  })
  it('GET /api/ranking は 200', async () => {
    const res = await app.request('/api/ranking', {}, env)
    expect(res.status).toBe(200)
  })
})
