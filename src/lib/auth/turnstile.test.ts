import { describe, expect, it, vi, afterEach } from 'vitest'
import { verifyTurnstileToken } from './turnstile.js'

describe('verifyTurnstileToken', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('キーが未設定ならfetchを呼ばず通過する', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await expect(verifyTurnstileToken({}, undefined)).resolves.toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('キー設定時トークンなしは拒否する', async () => {
    await expect(verifyTurnstileToken({ TURNSTILE_SECRET_KEY: 'secret' }, undefined)).resolves.toBe(false)
  })

  it('Siteverify成功なら通過する', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 200 })))
    await expect(verifyTurnstileToken({ TURNSTILE_SECRET_KEY: 'secret' }, 'tok', '1.2.3.4')).resolves.toBe(true)
  })

  it('Siteverify失敗なら拒否する', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: false }), { status: 200 })))
    await expect(verifyTurnstileToken({ TURNSTILE_SECRET_KEY: 'secret' }, 'tok')).resolves.toBe(false)
  })

  it('fetch例外なら拒否する', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network') }))
    await expect(verifyTurnstileToken({ TURNSTILE_SECRET_KEY: 'secret' }, 'tok')).resolves.toBe(false)
  })
})
