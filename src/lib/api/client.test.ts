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

  it('ブレーカー開放中に壊れたキャッシュは MotoGPApiError を投げる', async () => {
    const path = '/results/seasons'
    const get = vi.fn(async (key: string) =>
      key === `motogp:circuit-breaker`
        ? JSON.stringify({ failures: 3, until: Date.now() + 60000 })
        : null,
    )
    const localEnv = { CACHE: { get, put: vi.fn(async () => {}) } } as unknown as Env
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const promise = request(localEnv, path, schema, { ttl: 60 })
    await expect(promise).rejects.toBeInstanceOf(MotoGPApiError)
    await expect(promise).rejects.not.toBeInstanceOf(z.ZodError)
    await expect(promise).rejects.toThrow(/\/results\/seasons/)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('HTTPエラー時はレスポンス本文の抜粋もエラーに含める', async () => {
    vi.stubGlobal('fetch', vi.fn(async () =>
      new Response('blocked by firewall', { status: 403 })))
    await expect(request(env, '/results/seasons', schema, { ttl: 60 }))
      .rejects.toThrow(/blocked by firewall/)
  })

  it('fetch失敗時は原因をエラーメッセージに含める', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network down') }))
    await expect(request(env, '/results/seasons', schema, { ttl: 60 }))
      .rejects.toThrow(/network down/)
  })

  it('500 の後リトライして 200 の JSON を返す', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('[]', { status: 500 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ id: 's1', year: 2026 }]), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const result = await request(env, '/results/seasons', schema, { ttl: 60 })
    expect(result).toEqual([{ id: 's1', year: 2026 }])
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('CACHE.put に opts.ttl を expirationTtl として渡す', async () => {
    const put = vi.fn(async () => {})
    const localEnv = { CACHE: { get: vi.fn(async () => null), put } } as unknown as Env
    vi.stubGlobal('fetch', vi.fn(async () =>
      new Response(JSON.stringify([{ id: 's1', year: 2026 }]), { status: 200 })))
    await request(localEnv, '/results/seasons', schema, { ttl: 123 })
    expect(put).toHaveBeenCalledWith(
      'motogp:/results/seasons',
      JSON.stringify([{ id: 's1', year: 2026 }]),
      { expirationTtl: 123 },
    )
  })
})
