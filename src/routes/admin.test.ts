import { describe, expect, it, vi, beforeEach } from 'vitest'

vi.mock('../lib/auth/admin.js', () => ({
  recordAudit: vi.fn(async () => undefined),
}))
vi.mock('../lib/sync/all.js', () => ({
  syncAll: vi.fn(async () => [{ step: 'seasons', ok: 1, failed: 0 }]),
}))

import app from './admin.js'
import type { Env } from '../index.js'

const env = {
  DB: {} as Env['DB'],
  CACHE: {
    get: vi.fn(async () => null),
    put: vi.fn(async () => {}),
  } as unknown as Env['CACHE'],
} as Env

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 200 })))
})

describe('POST /sync/run', () => {
  it('同期結果のメッセージをHTMLで返す', async () => {
    const res = await app.request('/sync/run', { method: 'POST' }, env)
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('同期が完了しました')
  })
})

describe('POST /sync', () => {
  it('同期サマリ JSON を返す（認可は index の requireAdmin が担う）', async () => {
    const res = await app.request('/sync', { method: 'POST', headers: { host: 'example.com' } }, env)
    expect(res.status).toBe(200)
    expect(Array.isArray(await res.json())).toBe(true)
  })
})
