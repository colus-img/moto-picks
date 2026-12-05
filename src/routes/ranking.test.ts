import { describe, expect, it, vi } from 'vitest'

vi.mock('../../db/client.js', () => ({ getDb: () => ({
  select: () => ({
    from: () => ({
      innerJoin: () => ({
        orderBy: () => ({
          limit: () => ({
            offset: async () => [{ username: 'A', totalPoints: 50 }, { username: 'B', totalPoints: 50 }],
          }),
        }),
      }),
    }),
  }),
}) }))

import ranking from './ranking.js'

describe('GET /api/ranking', () => {
  it('同点は同順位、ID を返さない', async () => {
    const res = await ranking.request('/ranking?page=1&limit=20', {}, { DB: {}, CACHE: {}, AUTH_SECRET: 'x' } as never)
    const body = await res.json() as { ranking: Array<{ rank: number; username: string; totalPoints: number }> }
    expect(body.ranking[0].rank).toBe(1)
    expect(body.ranking[1].rank).toBe(1)
    expect(JSON.stringify(body)).not.toContain('userId')
  })
})
