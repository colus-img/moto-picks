import { describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'

const state = vi.hoisted(() => {
  let aiRow: Record<string, unknown> | null = null
  let scoreRow: Record<string, unknown> | null = null
  const sessionRow: Record<string, unknown> = { id: 's1', eventId: 'e1', kind: 'race', deadlineAt: '2999-01-01T00:00:00Z', resultFinalizedAt: 123 }
  const raceRows: Record<string, unknown>[] = []
  const notes: Record<string, unknown>[] = []
  const riders = [
    { id: 'r1', number: 1, name: 'R1' },
    { id: 'r2', number: 2, name: 'R2' },
    { id: 'r3', number: 3, name: 'R3' },
  ]
  const nameOf = (t: unknown) => String((t as Record<symbol, unknown>)[Symbol.for('drizzle:Name')] ?? '')
  const rowsFor = (table: unknown) => {
    switch (nameOf(table)) {
      case 'sessions': return [sessionRow]
      case 'ai_predictions': return aiRow ? [aiRow] : []
      case 'ai_scores': return scoreRow ? [scoreRow] : []
      case 'race_results': return raceRows
      case 'pre_race_notes': return notes
      case 'riders': return riders
      case 'events': return [{ id: 'e1', seasonId: 'season1', name: 'GP', startDate: '2026-05-01', circuitId: null }]
      case 'circuits': return []
      default: return []
    }
  }
  const applyInsert = (table: unknown, row: Record<string, unknown>) => {
    const n = nameOf(table)
    if (n === 'ai_predictions') aiRow = { ...row }
    else if (n === 'ai_scores') scoreRow = { ...row }
    else if (n === 'race_results') {
      const i = raceRows.findIndex((r) => r.sessionId === row.sessionId && r.riderId === row.riderId)
      if (i >= 0) raceRows[i] = { ...row }; else raceRows.push({ ...row })
    } else if (n === 'pre_race_notes') notes.push({ ...row })
  }
  const applyUpdate = (table: unknown, vals: Record<string, unknown>) => {
    const n = nameOf(table)
    if (n === 'ai_predictions' && aiRow) aiRow = { ...aiRow, ...vals }
    else if (n === 'pre_race_notes') { const r = notes[0]; if (r) notes[0] = { ...r, ...vals } }
  }
  const chain = (table: unknown) => {
    const obj: Record<string, unknown> = {
      where: () => obj,
      get: async () => rowsFor(table)[0],
      all: async () => rowsFor(table),
      orderBy: () => obj,
      limit: () => obj,
      offset: async () => rowsFor(table),
      then: (res: (v: unknown) => void, rej: (e: unknown) => void) => Promise.resolve(rowsFor(table)).then(res, rej),
    }
    return obj
  }
  const db = {
    select: () => ({ from: (t: unknown) => chain(t) }),
    insert: (t: unknown) => ({
      values: (row: Record<string, unknown>) => {
        let done = false
        const once = () => { if (!done) { done = true; applyInsert(t, row) } }
        return {
          onConflictDoUpdate: async () => { once() },
          onConflictDoNothing: async () => { once() },
          then: (res: (v: unknown) => void, rej: (e: unknown) => void) => { once(); return Promise.resolve(undefined).then(res, rej) },
        }
      },
    }),
    update: (t: unknown) => ({ set: (vals: Record<string, unknown>) => ({ where: async () => { applyUpdate(t, vals) } }) }),
    delete: (t: unknown) => ({ where: async () => { if (nameOf(t) === 'ai_scores') scoreRow = null } }),
  }
  return {
    db,
    get aiRow() { return aiRow },
    get scoreRow() { return scoreRow },
    raceRows,
    notes,
    reset() { aiRow = null; scoreRow = null; raceRows.length = 0; notes.length = 0; sessionRow.resultFinalizedAt = 123 },
    setFinalized(v: number | null) { sessionRow.resultFinalizedAt = v },
  }
})

vi.mock('../../db/client.js', () => ({ getDb: () => state.db }))
vi.mock('../lib/auth/admin.js', () => ({ recordAudit: vi.fn(async () => undefined) }))
vi.mock('../lib/api/results.js', () => ({
  getClassification: vi.fn(async () => [
    { position: 1, rider: { id: 'r1', name: 'R1', number: 1 }, points: 25 },
    { position: 2, rider: { id: 'r2', name: 'R2', number: 2 }, points: 20 },
    { position: 3, rider: { id: 'r3', name: 'R3', number: 3 }, points: 16 },
  ]),
}))

import adminAi from './adminAi.js'
import adminPreRace from './adminPreRace.js'
import { getAiPrediction } from '../lib/scoring/ai.js'
import { finalizeSession } from '../lib/results/finalize.js'
import type { AuthSessionData } from '../lib/auth/session.js'
import type { Env } from '../index.js'

const app = new Hono<{ Bindings: Env; Variables: { session: AuthSessionData } }>()
app.use('*', async (c, next) => { c.set('session', { userId: 'admin1' }); await next() })
app.route('/admin', adminAi)
app.route('/admin', adminPreRace)

const env = {
  DB: {} as Env['DB'],
  CACHE: { get: async () => null, put: async () => undefined, delete: async () => undefined },
} as unknown as Env

const saveDraft = () => app.request('/admin/ai-predictions', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ sessionId: 's1', first: 'r1', second: 'r2', third: 'r3', rationale: '速い' }),
}, env)

describe('AI予想の下書き/公開ライフサイクル', () => {
  it('保存は下書きで採点しない。公開後にだけ取得できる', async () => {
    state.reset()
    expect((await saveDraft()).status).toBe(200)
    expect(state.aiRow?.status).toBe('draft')
    expect(state.scoreRow).toBeNull()
    expect(await getAiPrediction(env, 's1')).toBeNull()

    const pub = await app.request('/admin/ai-predictions/publish', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: 's1' }),
    }, env)
    expect(pub.status).toBe(200)
    expect(state.aiRow?.status).toBe('published')
    const got = await getAiPrediction(env, 's1')
    expect(got?.first).toBe('r1')
  })

  it('公開済みを下書きに戻すとAIスコアが消える', async () => {
    expect((await saveDraft()).status).toBe(200)
    const pub = await app.request('/admin/ai-predictions/publish', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: 's1' }),
    }, env)
    expect(pub.status).toBe(200)
    expect(state.scoreRow).not.toBeNull()
    expect((await saveDraft()).status).toBe(200)
    expect(state.aiRow?.status).toBe('draft')
    expect(state.scoreRow).toBeNull()
  })

  it('結果確定で公開済みAIが採点される（レース前公開でも0点固定にならない）', async () => {
    state.reset()
    expect((await saveDraft()).status).toBe(200)
    const pub = await app.request('/admin/ai-predictions/publish', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: 's1' }),
    }, env)
    expect(pub.status).toBe(200)
    const out = await finalizeSession(env, 's1', 2026)
    expect(out.ok).toBe(true)
    expect(state.scoreRow?.points).toBe(122)
  })

  it('未確定セッションへの公開では採点せず、確定時に採点される', async () => {
    state.reset()
    state.setFinalized(null)
    expect((await saveDraft()).status).toBe(200)
    const pub = await app.request('/admin/ai-predictions/publish', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: 's1' }),
    }, env)
    expect(pub.status).toBe(200)
    expect(state.scoreRow).toBeNull()
    const before = await getAiPrediction(env, 's1')
    expect(before?.points).toBeNull()
    const out = await finalizeSession(env, 's1', 2026)
    expect(out.ok).toBe(true)
    expect(state.scoreRow?.points).toBe(122)
    const after = await getAiPrediction(env, 's1')
    expect(after?.points).toBe(122)
    state.setFinalized(123)
  })

  it('プレビュー（一覧）に根拠テキストが表示される', async () => {
    state.reset()
    expect((await saveDraft()).status).toBe(200)
    const res = await app.request('/admin/pre-race', {}, env)
    const body = await res.text()
    expect(res.status).toBe(200)
    expect(body).toContain('速い')
  })

  it('不正なkindのメモは保存しない', async () => {
    state.reset()
    const body = new URLSearchParams({ eventId: 'e1', kind: 'bogus', title: 'x', body: 'y' })
    const res = await app.request('/admin/pre-race-notes', { method: 'POST', body }, env)
    expect(res.status).toBe(400)
    expect(state.notes).toHaveLength(0)
  })

  it('存在しないメモの公開は404', async () => {
    state.reset()
    const res = await app.request('/admin/pre-race-notes/bogus-id/publish', { method: 'POST' }, env)
    expect(res.status).toBe(404)
  })

  it('事前メモは下書き保存され、公開で isPublished になる', async () => {
    state.reset()
    const body = new URLSearchParams({ eventId: 'e1', kind: 'alert', title: '欠場情報', body: 'R1 が欠場' })
    const res = await app.request('/admin/pre-race-notes', { method: 'POST', body }, env)
    expect(res.status).toBe(200)
    expect(state.notes[0]?.isPublished).toBeFalsy()
    const id = String(state.notes[0]?.id)
    const pub = await app.request(`/admin/pre-race-notes/${id}/publish`, { method: 'POST' }, env)
    expect(pub.status).toBe(200)
    expect(state.notes[0]?.isPublished).toBe(true)
  })
})
