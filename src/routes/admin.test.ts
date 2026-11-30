import { describe, expect, it, vi, beforeEach } from 'vitest'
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

describe('POST /sync', () => {
  it('localhost 以外は 403', async () => {
    const res = await app.request('/sync', { method: 'POST', headers: { host: 'example.com' } }, env)
    expect(res.status).toBe(403)
  })
  it('localhost は同期サマリ JSON を返す', async () => {
    const res = await app.request('/sync', { method: 'POST', headers: { host: 'localhost' } }, env)
    expect(res.status).toBe(200)
    expect(Array.isArray(await res.json())).toBe(true)
  })
})
