import { describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'

const tiedRows = [{ username: 'A', totalPoints: 50 }, { username: 'B', totalPoints: 50 }]
const scoreRows = tiedRows.map((r) => ({ ...r, userId: r.username === 'A' ? 'u1' : 'u2' }))
let currentUserId = 'u1'
const session: { userId?: string } = { userId: 'u1' }

vi.mock('../../db/client.js', () => ({ getDb: () => ({
  select: (fields?: Record<string, unknown>) => ({
    from: (table: Record<symbol, unknown>) => {
      const name = String(table[Symbol.for('drizzle:Name')] ?? '')
      if (name === 'prediction_scores') {
        return { where: async () => [] }
      }
      if (name === 'user_scores') {
        if (fields && 'username' in fields) {
          return {
            innerJoin: () => ({
              orderBy: () => Object.assign(Promise.resolve(scoreRows), {
                limit: () => ({ offset: async () => scoreRows }),
              }),
            }),
          }
        }
        return {
          where: () => ({
            get: async () => currentUserId === 'u1' ? { userId: 'u1', totalPoints: 50 } : undefined,
          }),
          orderBy: (...orderArgs: unknown[]) => async () =>
            orderArgs.length >= 2 ? scoreRows : [...scoreRows].reverse(),
        }
      }
      throw new Error(`unexpected table: ${name}`)
    },
  }),
}) }))

import ranking from './ranking.js'

const app = new Hono<{ Variables: { session: { userId?: string } } }>()
app.use('*', async (c, next) => { c.set('session', session); await next() })
app.route('/api', ranking)

const env = { DB: {}, CACHE: {}, AUTH_SECRET: 'x' } as never

describe('GET /api/ranking', () => {
  it('同点は同順位、ID を返さない', async () => {
    const res = await app.request('/api/ranking?page=1&limit=20', {}, env)
    const body = await res.json() as { ranking: Array<{ rank: number; username: string; totalPoints: number }> }
    expect(body.ranking[0].rank).toBe(1)
    expect(body.ranking[1].rank).toBe(1)
    expect(JSON.stringify(body)).not.toContain('userId')
  })
})

describe('GET /api/me/rank', () => {
  it('同点同順位: joined ordered rows deterministically give the tied user rank 1', async () => {
    currentUserId = 'u1'
    session.userId = 'u1'
    const res = await app.request('/api/me/rank', {}, env)
    const body = await res.json() as { rank: number | null; totalPoints: number; hitCount: number }
    expect(body.rank).toBe(1)
    expect(body.totalPoints).toBe(50)
  })

  it('no userScores row returns rank null without searching for zero', async () => {
    currentUserId = 'u3'
    session.userId = 'u3'
    const res = await app.request('/api/me/rank', {}, env)
    const body = await res.json() as { rank: number | null; totalPoints: number; hitCount: number }
    expect(body).toEqual({ rank: null, totalPoints: 0, hitCount: 0 })
  })
})
