import { describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'

const nextSession = {
  id: 's1',
  eventId: 'e1',
  deadlineAt: new Date(Date.now() + 60000).toISOString(),
  kind: 'race',
  resultFinalizedAt: null,
}
let riders = [{ id: 'r1', number: 33, name: 'Binder' }]
let aiRow: Record<string, unknown> | undefined
let notes: Array<{ kind: string; title: string; body: string; createdAt: number }> = []
const trendSessions = [{ ...nextSession, resultFinalizedAt: 1 }]
const resultRows = [{ sessionId: 's1', riderId: 'r1', position: 1 }]

vi.mock('../../db/client.js', () => ({
  getDb: () => ({
    select: () => ({
      from: (table: Record<symbol, unknown>) => {
        const name = String(table[Symbol.for('drizzle:Name')] ?? '')
        if (name === 'riders') return { all: async () => riders, where: () => ({ all: async () => riders, orderBy: () => ({ limit: () => ({ all: async () => riders }), all: async () => riders }) }), orderBy: () => ({ limit: () => ({ all: async () => riders }), all: async () => riders }) }
        if (name === 'ai_predictions') return { where: () => ({ get: async () => aiRow }) }
        if (name === 'predictions') return { where: () => ({ get: async () => undefined }) }
        if (name === 'user_scores') return { where: () => ({ get: async () => undefined }), all: async () => [] }
        if (name === 'sessions') {
          const limited = { get: async () => nextSession, all: async () => trendSessions }
          return {
            where: () => ({ get: async () => nextSession, orderBy: () => ({ limit: () => limited, all: async () => trendSessions }) }),
            orderBy: () => ({ limit: () => limited, all: async () => trendSessions }),
          }
        }
        if (name === 'race_results') return { all: async () => resultRows }
        if (name === 'events') return { where: () => ({ get: async () => ({ id: 'e1', seasonId: 'season1', name: 'GP', startDate: '2026-05-01', circuitId: null }) }) }
        if (name === 'circuits') return { where: () => ({ get: async () => undefined }) }
        if (name === 'pre_race_notes') return { where: () => ({ all: async () => notes }) }
        throw new Error(`unexpected table: ${name}`)
      },
    }),
  }),
}))

import pages from './pages.js'

const env = { DB: {}, CACHE: {}, AUTH_SECRET: 'x' } as never
const req = (path: string) => {
  const app = new Hono<{ Variables: { session: { userId?: string } } }>()
  app.use('*', async (c, next) => { c.set('session', { userId: 'u1' }); await next() })
  app.route('/', pages)
  return app.request(path, {}, env)
}

describe('pages', () => {
  it('ダッシュボードは HTML を返す', async () => {
    const res = await req('/')
    const body = await res.text()
    expect(res.status).toBe(200)
    expect(body).toContain('<html')
    expect(body).toContain('MotoPicks')
  })

  it('ピッカーの送信結果はAlpineのsubmitハンドラで表示する', async () => {
    const res = await req('/races/s1/predict')
    const body = await res.text()
    expect(body).toContain('@submit.prevent="submit()"')
    expect(body).not.toContain('hx-on::after-request')
  })

  it('分析画面のメモは alert → course → memo の順で表示される', async () => {
    notes = [
      { kind: 'memo', title: 'MEMO', body: 'm', createdAt: 1 },
      { kind: 'course', title: 'COURSE', body: 'c', createdAt: 2 },
      { kind: 'alert', title: 'ALERT', body: 'a', createdAt: 3 },
    ]
    const res = await req('/races/s1/analysis')
    const body = await res.text()
    expect(res.status).toBe(200)
    expect(body.indexOf('ALERT')).toBeLessThan(body.indexOf('COURSE'))
    expect(body.indexOf('COURSE')).toBeLessThan(body.indexOf('MEMO'))
    notes = []
  })

  it('AI予想が下書きならダッシュボードに出さない', async () => {
    aiRow = { sessionId: 's1', firstRiderId: 'r1', secondRiderId: 'r1', thirdRiderId: 'r1', rationale: 'x', status: 'draft' }
    const res = await req('/')
    const body = await res.text()
    expect(body).toContain('AI予想は準備中です')
    expect(body).not.toContain('AI予想: 1位')
    aiRow = undefined
  })

  it('AI予想が公開済みならダッシュボードに出る', async () => {
    aiRow = { sessionId: 's1', firstRiderId: 'r1', secondRiderId: 'r1', thirdRiderId: 'r1', rationale: 'x', status: 'published' }
    const res = await req('/')
    const body = await res.text()
    expect(body).toContain('AI予想: 1位')
    expect(body).toContain('Binder')
    aiRow = undefined
  })

  it('ピッカーは sticky 枠と Alpine を持つ', async () => {
    const res = await req('/races/s1/predict')
    const body = await res.text()
    expect(body).toContain('x-data')
    expect(body).toContain('sticky-picks')
  })

  it('ピッカーは3スロットと rider ボタン、正しい hidden name を持つ', async () => {
    const body = await (await req('/races/s1/predict')).text()
    expect(body).toContain('sessionId')
    expect(body).toContain('name="first"')
    expect(body).toContain('name="second"')
    expect(body).toContain('name="third"')
    expect(body).toContain('@submit.prevent="submit()"')
    expect(body).toContain('pick(')
    expect(body).toContain('remove(')
  })

  it('ピッカーは rider 名を Alpine の属性に埋め込まない', async () => {
    const original = riders
    riders = [{ id: 'r1', number: 33, name: "'); alert(1); //" }]
    try {
      const body = await (await req('/races/s1/predict')).text()
      expect(body).toContain('dataset.riderId')
      expect(body).not.toContain("pick('r1'")
      expect(body).not.toContain("pick('")
      expect(body).toContain('data-rider-id="r1"')
      expect(body).not.toContain('x-text="r.name"')
      expect(body).toContain('message:')
      expect(body).toContain("'); alert(1); //")
    } finally {
      riders = original
    }
  })

  it('分析画面は SSR の順位推移データを含む', async () => {
    const body = await (await req('/races/s1/analysis')).text()
    expect(body).toContain('<html')
    expect(body).toContain('Binder')
    expect(body).toContain('事前分析')
  })

  it('countdown 断片は HTML 断片のみを返す', async () => {
    const res = await req('/fragments/countdown')
    const body = await res.text()
    expect(res.status).toBe(200)
    expect(body).not.toContain('<html')
    expect(body).toContain('race')
  })
})
