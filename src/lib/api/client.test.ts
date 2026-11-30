import { describe, expect, it, vi, beforeEach } from 'vitest'
import { z } from 'zod'
import { request, MotoGPApiError } from './client.js'
import type { Env } from '../../index.js'

const schema = z.array(z.object({ id: z.string(), year: z.number() }))
const env = { CACHE: {
  get: vi.fn(async () => null),
  put: vi.fn(async () => {}),
} } as unknown as Env

describe('request', () => {
  beforeEach(() => vi.clearAllMocks())

  it('fetch した JSON を Zod で検証して返す', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify([{ id: 's1', year: 2026 }]), { status: 200 })))
    const result = await request(env, '/results/seasons', schema, { ttl: 60 })
    expect(result).toEqual([{ id: 's1', year: 2026 }])
  })

  it('スキーマ不一致なら MotoGPApiError を投げる', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify([{ id: 1 }]), { status: 200 })))
    await expect(request(env, '/results/seasons', schema, { ttl: 60 })).rejects.toBeInstanceOf(MotoGPApiError)
  })

  it('キャッシュがある場合は fetch しない', async () => {
    const cached = JSON.stringify([{ id: 's1', year: 2026 }])
    const get = vi.fn(async () => cached)
    const localEnv = { CACHE: { get, put: vi.fn(async () => {}) } } as unknown as Env
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const result = await request(localEnv, '/results/seasons', schema, { ttl: 60 })
    expect(result).toEqual([{ id: 's1', year: 2026 }])
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
