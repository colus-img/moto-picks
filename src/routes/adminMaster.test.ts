import { describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'

const state = vi.hoisted(() => {
  const updates: Array<{ table: string; vals: Record<string, unknown> }> = []
  const inserts: Array<{ table: string; row: Record<string, unknown> }> = []
  let circuitExisting: Record<string, unknown> | undefined
  const existingByTable: Record<string, Record<string, unknown> | undefined> = {
    events: { id: 'e1' },
    sessions: { id: 's1' },
    riders: { id: 'r1' },
  }
  const nameOf = (t: unknown) => String((t as Record<symbol, unknown>)[Symbol.for('drizzle:Name')] ?? '')
  const db = {
    select: () => ({
      from: (t: unknown) => ({
        where: () => ({ get: async () => (nameOf(t) === 'circuits' ? circuitExisting : existingByTable[nameOf(t)]) }),
      }),
    }),
    insert: (t: unknown) => ({
      values: (row: Record<string, unknown>) => ({
        then: (res: (v: unknown) => void, rej: (e: unknown) => void) => {
          inserts.push({ table: nameOf(t), row })
          return Promise.resolve(undefined).then(res, rej)
        },
        onConflictDoUpdate: async () => { inserts.push({ table: nameOf(t), row }) },
      }),
    }),
    update: (t: unknown) => ({
      set: (vals: Record<string, unknown>) => ({
        where: async () => { updates.push({ table: nameOf(t), vals }) },
      }),
    }),
  }
  return {
    db, updates, inserts,
    setCircuit(v: Record<string, unknown> | undefined) { circuitExisting = v },
    setExisting(table: string, v: Record<string, unknown> | undefined) { existingByTable[table] = v },
    reset() { updates.length = 0; inserts.length = 0; circuitExisting = undefined; existingByTable.events = { id: 'e1' }; existingByTable.sessions = { id: 's1' }; existingByTable.riders = { id: 'r1' } },
  }
})

vi.mock('../../db/client.js', () => ({ getDb: () => state.db }))
vi.mock('../lib/auth/admin.js', () => ({ recordAudit: vi.fn(async () => undefined) }))

import adminMaster from './adminMaster.js'
import type { AuthSessionData } from '../lib/auth/session.js'
import type { Env } from '../index.js'

const app = new Hono<{ Bindings: Env; Variables: { session: AuthSessionData } }>()
app.use('*', async (c, next) => { c.set('session', { userId: 'admin1' }); await next() })
app.route('/admin', adminMaster)
const env = { DB: {}, CACHE: {} } as unknown as Env
const form = (path: string, fields: Record<string, string>) =>
  app.request(path, { method: 'POST', body: new URLSearchParams(fields) }, env)

describe('adminMaster actions', () => {
  it('サーキット新規作成は manual ID でinsertする', async () => {
    state.reset()
    const res = await form('/admin/master/circuits', { name: 'Motegi', characteristics: 'ストレート重視' })
    expect(res.status).toBe(302)
    expect(state.inserts).toHaveLength(1)
    expect(state.inserts[0].row).toMatchObject({ name: 'Motegi', characteristics: 'ストレート重視' })
    expect(String(state.inserts[0].row.id)).toMatch(/^manual:/)
  })

  it('同名サーキットはinsertせず特性を更新する', async () => {
    state.reset()
    state.setCircuit({ id: 'c1', name: 'Motegi', characteristics: 'old' })
    await form('/admin/master/circuits', { name: 'Motegi', characteristics: 'new' })
    expect(state.inserts).toHaveLength(0)
    expect(state.updates[0]).toMatchObject({ table: 'circuits', vals: { characteristics: 'new' } })
  })

  it('グランプリ更新でcircuitIdとisOverriddenをセットする', async () => {
    state.reset()
    await form('/admin/master/events/e1', { name: '日本GP', startDate: '2026-05-01', circuitId: 'c1' })
    expect(state.updates[0]).toMatchObject({ vals: { circuitId: 'c1', isOverridden: true } })
  })

  it('セッション締切更新でisOverriddenをセットする', async () => {
    state.reset()
    await form('/admin/master/sessions/s1', { deadlineAt: '2026-05-03T12:55:00Z' })
    expect(state.updates[0]).toMatchObject({ vals: { deadlineAt: '2026-05-03T12:55:00Z', isOverridden: true } })
  })

  it('欠場切替でisAbsentとisOverriddenをセットする', async () => {
    state.reset()
    await form('/admin/master/riders/r1/absent', { isAbsent: 'on' })
    expect(state.updates[0]).toMatchObject({ vals: { isAbsent: true, isOverridden: true } })
    state.reset()
    await form('/admin/master/riders/r1/absent', {})
    expect(state.updates[0]).toMatchObject({ vals: { isAbsent: false, isOverridden: true } })
  })

  it('開始日と締切はISOへ正規化して保存する', async () => {
    state.reset()
    await form('/admin/master/events/e1', { name: '日本GP', startDate: '2026-05-01T09:00:00+09:00', circuitId: '' })
    expect(state.updates[0].vals.startDate).toBe('2026-05-01T00:00:00Z')
    state.reset()
    await form('/admin/master/sessions/s1', { deadlineAt: '2026-05-03T12:55:00+09:00' })
    expect(state.updates[0].vals.deadlineAt).toBe('2026-05-03T03:55:00Z')
  })

  it('存在しないイベント/ライダーの更新は404で何も更新しない', async () => {
    state.reset()
    state.setExisting('events', undefined)
    const res = await form('/admin/master/events/e1', { name: 'X', startDate: '2026-05-01T00:00:00Z', circuitId: '' })
    expect(res.status).toBe(404)
    expect(state.updates).toHaveLength(0)

    state.reset()
    state.setExisting('riders', undefined)
    const res2 = await form('/admin/master/riders/r1/absent', { isAbsent: 'on' })
    expect(res2.status).toBe(404)
    expect(state.updates).toHaveLength(0)
  })

  it('代役追加はmanual IDでinsertする', async () => {
    state.reset()
    await form('/admin/master/riders', { number: '99', name: '代役ライダー', teamId: '' })
    expect(state.inserts).toHaveLength(1)
    expect(state.inserts[0].row).toMatchObject({ number: 99, name: '代役ライダー', teamId: null, isAbsent: false, isOverridden: true })
    expect(String(state.inserts[0].row.id)).toMatch(/^manual:/)
  })
})
