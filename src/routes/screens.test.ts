import { describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'
import { users, userScores, predictionScores, aiScores, aiPredictions } from '../../db/schema.js'
import type { Env } from '../index.js'
import type { AuthSessionData } from '../lib/auth/session.js'

const holder = vi.hoisted(() => ({
  tables: new Map<unknown, unknown[]>(),
}))

vi.mock('../../db/client.js', () => ({
  getDb: () => ({
    select: () => ({
      from: (table: unknown) => {
        const rows = holder.tables.get(table) ?? []
        return {
          all: async () => rows,
          where: () => ({
            get: async () => rows[0],
            all: async () => rows,
          }),
        }
      },
    }),
  }),
}))

import screens from './screens.js'

const env = { DB: {}, CACHE: {}, AUTH_SECRET: 'x' } as Env

function guestApp() {
  const app = new Hono<{ Bindings: Env; Variables: { session: AuthSessionData } }>()
  app.use('*', async (c, next) => { c.set('session', {}); await next() })
  app.route('/', screens)
  return app
}

function userApp(userId: string) {
  const app = new Hono<{ Bindings: Env; Variables: { session: AuthSessionData } }>()
  app.use('*', async (c, next) => { c.set('session', { userId }); await next() })
  app.route('/', screens)
  return app
}

function setTables(entries: Array<[unknown, unknown[]]>) {
  holder.tables = new Map(entries)
}

describe('screens', () => {
  it('ランキングは username のみで同点同順位', async () => {
    setTables([
      [userScores, [
        { userId: 'u1', totalPoints: 50 },
        { userId: 'u2', totalPoints: 50 },
        { userId: 'u3', totalPoints: 30 },
      ]],
      [users, [
        { id: 'u1', username: 'ライダー1' },
        { id: 'u2', username: 'ライダー2' },
        { id: 'u3', username: 'ライダー3' },
      ]],
      [predictionScores, []],
      [aiScores, []],
    ])
    const res = await guestApp().request('/ranking', {}, env)
    const body = await res.text()
    expect(res.status).toBe(200)
    expect(body).toContain('ライダー1')
    expect(body).not.toContain('userId')
  })

  it('対AI表示: AI予想が下書きなら比較結果を出さない', async () => {
    setTables([
      [users, [{ id: 'u1', username: 'ライダー1' }]],
      [userScores, [{ userId: 'u1', totalPoints: 10 }]],
      [predictionScores, [{ userId: 'u1', sessionId: 's1', points: 10, hitCount: 0, updatedAt: 1 }]],
      [aiScores, [{ sessionId: 's1', points: 999, hitCount: 0 }]],
      [aiPredictions, [{ sessionId: 's1', status: 'draft' }]],
    ])
    const res = await userApp('u1').request('/ranking', {}, env)
    const body = await res.text()
    expect(res.status).toBe(200)
    expect(body).not.toContain('勝ち')
    expect(body).not.toContain('負け')
    expect(body).not.toContain('引き分け')
  })

  it('戦績: ゲストはログイン案内', async () => {
    setTables([])
    const res = await guestApp().request('/me', {}, env)
    expect(await res.text()).toContain('ログインしてください')
  })

  it('戦績: 本人は ID と累計を表示', async () => {
    setTables([
      [users, [{ id: 'u1', username: 'ライダー1' }]],
      [userScores, [{ userId: 'u1', totalPoints: 122 }]],
      [predictionScores, [{ userId: 'u1', sessionId: 's1', points: 122, hitCount: 3, updatedAt: 1 }]],
      [aiScores, []],
    ])
    const res = await userApp('u1').request('/me', {}, env)
    const body = await res.text()
    expect(body).toContain('u1')
    expect(body).toContain('ライダー1')
    expect(body).toContain('122')
  })
})
