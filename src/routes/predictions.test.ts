import { describe, expect, it, vi, beforeEach } from 'vitest'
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

const body = JSON.stringify({ sessionId: 's1', first: 'r1', second: 'r2', third: 'r3' })
const postHeaders = { 'content-type': 'application/json' }
const userGet = async () => ({ id: 'u1', consentedAt: 1 })
const selectWithSession = (sessionRow: object) => ({
  from: () => ({
    where: () => ({
      get: async () => sessionRow,
      all: async () => [],
    }),
  }),
})
function defaultSelect() {
  return {
    from: () => ({
      where: () => ({
        get: async () => ({
          id: 's1', deadlineAt: new Date(Date.now() + 60000).toISOString(),
          resultFinalizedAt: null, consentedAt: 1,
        }),
        all: async () => [{ id: 'r1', isAbsent: false }, { id: 'r2', isAbsent: false }, { id: 'r3', isAbsent: false }],
      }),
    }),
  }
}
function mockSessionRow(sessionRow: object) {
  dbMock.select
    .mockImplementationOnce(() => ({ from: () => ({ where: () => ({ get: userGet }) }) }) as never)
    .mockImplementationOnce(() => selectWithSession(sessionRow) as never)
}

beforeEach(() => {
  dbMock.select.mockReset().mockImplementation(() => defaultSelect() as never)
})

describe('POST /api/predictions', () => {
  it('締切前は登録できる', async () => {
    const res = await app.request('/api/predictions', {
      method: 'POST', headers: postHeaders, body,
    }, env)
    expect(res.status).toBe(200)
  })
  it('重複ライダーは 400', async () => {
    const res = await app.request('/api/predictions', {
      method: 'POST', headers: postHeaders,
      body: JSON.stringify({ sessionId: 's1', first: 'r1', second: 'r1', third: 'r3' }),
    }, env)
    expect(res.status).toBe(400)
  })
})

describe('POST /api/predictions guard paths', () => {
  it('未認証 (session.userId なし) は 401', async () => {
    const unauthApp = new Hono<{ Variables: { session: { userId?: string } } }>()
    unauthApp.use('*', async (c, next) => { c.set('session', {}); await next() })
    unauthApp.route('/api', predictions)
    const res = await unauthApp.request('/api/predictions', {
      method: 'POST', headers: postHeaders, body,
    }, env)
    expect(res.status).toBe(401)
  })

  it('締切超過 session は 403', async () => {
    const pastDeadline = new Date(Date.now() - 60000).toISOString()
    mockSessionRow({ id: 's1', deadlineAt: pastDeadline, resultFinalizedAt: null })
    const res = await app.request('/api/predictions', {
      method: 'POST', headers: postHeaders, body,
    }, env)
    expect(res.status).toBe(403)
  })

  it('resultFinalizedAt 設定済み session は 403', async () => {
    mockSessionRow({
      id: 's1', deadlineAt: new Date(Date.now() + 60000).toISOString(),
      resultFinalizedAt: 12345,
    })
    const res = await app.request('/api/predictions', {
      method: 'POST', headers: postHeaders, body,
    }, env)
    expect(res.status).toBe(403)
  })
})
