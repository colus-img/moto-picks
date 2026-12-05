import { describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'

const dbMock = vi.hoisted(() => ({
  select: vi.fn(() => ({
    from: vi.fn(() => ({
      where: vi.fn(() => ({
        get: vi.fn(async () => ({
          id: 's1', deadlineAt: new Date(Date.now() + 60000).toISOString(),
          resultFinalizedAt: null, consentedAt: 1,
        })),
        all: vi.fn(async () => [{ id: 'r1', isAbsent: false }, { id: 'r2', isAbsent: false }, { id: 'r3', isAbsent: false }]),
      })),
    })),
  })),
  insert: vi.fn(() => ({ values: vi.fn(() => ({ onConflictDoUpdate: vi.fn(async () => undefined) })) })),
}))
vi.mock('../../db/client.js', () => ({ getDb: () => dbMock }))

import predictions from './predictions.js'

const session = { userId: 'u1', consentedAt: 1 }
const env = { DB: {}, CACHE: {}, AUTH_SECRET: 'x' } as never
const app = new Hono<{ Variables: { session: { userId?: string } } }>()
app.use('*', async (c, next) => { c.set('session', session); await next() })
app.route('/api', predictions)

describe('POST /api/predictions', () => {
  it('締切前は登録できる', async () => {
    const res = await app.request('/api/predictions', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: 's1', first: 'r1', second: 'r2', third: 'r3' }),
    }, env)
    expect(res.status).toBe(200)
  })
  it('重複ライダーは 400', async () => {
    const res = await app.request('/api/predictions', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: 's1', first: 'r1', second: 'r1', third: 'r3' }),
    }, env)
    expect(res.status).toBe(400)
  })
})
