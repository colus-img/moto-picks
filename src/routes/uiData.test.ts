import { describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'

const db = vi.hoisted(() => {
  const riders = [{ id: 'r1', number: 33, name: 'Binder' }]
  const nextSession = {
    id: 's1',
    deadlineAt: new Date(Date.now() + 60000).toISOString(),
    kind: 'race',
    eventId: 'e1',
    resultFinalizedAt: null,
  }
  const trendSessions = [{ ...nextSession, resultFinalizedAt: 1 }]
  const prediction = { first: 'r1', second: 'r2', third: 'r3' }
  const resultRows = [{ sessionId: 's1', riderId: 'r1', position: 1 }]
  const limited = {
    get: vi.fn(async () => nextSession),
    all: vi.fn(async () => trendSessions),
  }
  return {
    select: vi.fn(() => ({
      from: vi.fn(() => ({
        where: vi.fn(() => ({
          all: vi.fn(async () => riders),
          get: vi.fn(async () => prediction),
          orderBy: vi.fn(() => ({
            limit: vi.fn(() => limited),
            all: vi.fn(async () => riders),
          })),
        })),
        orderBy: vi.fn(() => ({
          limit: vi.fn(() => limited),
          all: vi.fn(async () => trendSessions),
        })),
        all: vi.fn(async () => resultRows),
      })),
    })),
    state: { riders, nextSession, prediction, resultRows },
  }
})
vi.mock('../../db/client.js', () => ({ getDb: () => db }))

import ui from './uiData.js'
import type { Env } from '../index.js'

const session = { userId: 'u1', consentedAt: 1 }
const env = { DB: {}, CACHE: {}, AUTH_SECRET: 'x' } as never
const app = new Hono<{ Bindings: Env; Variables: { session: typeof session } }>()
app.use('*', async (c, next) => { c.set('session', session); await next() })
app.route('/api', ui)
const req = (path: string) => app.request(`/api${path}`, {}, env)

describe('ui data', () => {
  it('riders は isAbsent=false を返す', async () => {
    const res = await req('/riders')
    expect(res.status).toBe(200)
    expect((await res.json() as unknown[]).length).toBe(1)
  })
  it('next は直近の未締切セッションを返す', async () => {
    const res = await req('/sessions/next')
    expect((await res.json() as { sessionId: string }).sessionId).toBe('s1')
  })
  it('predictions は自分の予想を返す', async () => {
    const res = await req('/predictions/s1')
    expect(await res.json()).toEqual({ first: 'r1', second: 'r2', third: 'r3' })
  })
  it('trend は確定済み直近3セッションを返す', async () => {
    const res = await req('/trend')
    const body = await res.json() as { sessions: { sessionId: string }[] }
    expect(body.sessions[0].sessionId).toBe('s1')
  })
})
