import { describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'

const authMock = vi.hoisted(() => ({
  ensureUser: vi.fn(async () => ({ id: 'u1', username: 'ライダー1', isAnonymous: true, consentedAt: null, createdAt: 1 })),
  issueOtp: vi.fn(async () => '123456'),
  claimOtp: vi.fn(async () => ({ userId: 'u1' })),
}))
vi.mock('../lib/auth/user.js', () => authMock)
vi.mock('../lib/auth/otp.js', () => authMock)
vi.mock('../lib/auth/rateLimit.js', () => ({
  checkRate: vi.fn(async () => true),
  recordFailure: vi.fn(async () => undefined),
}))
vi.mock('../lib/auth/session.js', () => ({ hashIp: (s: string) => s }))
vi.mock('../lib/auth/turnstile.js', () => ({
  verifyTurnstileToken: vi.fn(async () => true),
}))

import authRoutes from './auth.js'
import { verifyTurnstileToken } from '../lib/auth/turnstile.js'
import type { Env } from '../index.js'

const session: { userId?: string } = { userId: 'u1' }
const env = {
  DB: {} as Env['DB'],
  CACHE: { get: vi.fn(async () => null), put: vi.fn(async () => {}) } as unknown as Env['CACHE'],
  AUTH_SECRET: 'test-secret',
} as Env

const app = new Hono<{ Bindings: Env; Variables: { session: typeof session } }>()
app.use('*', async (c, next) => {
  c.set('session', session)
  await next()
})
app.route('/', authRoutes)

describe('auth routes', () => {
  it('anonymous は id と username を返す', async () => {
    const res = await app.request('/anonymous', { method: 'POST' }, env)
    expect(res.status).toBe(200)
    expect((await res.json() as { id: string }).id).toBe('u1')
  })
  it('Turnstile検証失敗ならanonymous発行は403', async () => {
    vi.mocked(verifyTurnstileToken).mockResolvedValueOnce(false)
    const res = await app.request('/anonymous', { method: 'POST' }, env)
    expect(res.status).toBe(403)
  })

  it('Turnstile検証失敗ならOTP発行は403', async () => {
    vi.mocked(verifyTurnstileToken).mockResolvedValueOnce(false)
    const res = await app.request('/otp/issue', { method: 'POST' }, env)
    expect(res.status).toBe(403)
  })

  it('otp issue は 6 桁コードを返す', async () => {
    const res = await app.request('/otp/issue', { method: 'POST' }, env)
    expect((await res.json() as { otp: string }).otp).toBe('123456')
  })
  it('otp claim は userId を返す', async () => {
    const res = await app.request('/otp/claim', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: 'u1', otp: '123456' }),
    }, env)
    expect((await res.json() as { userId: string }).userId).toBe('u1')
  })
  it('不正な JSON は 400 を返す', async () => {
    const res = await app.request('/otp/claim', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{broken',
    }, env)
    expect(res.status).toBe(400)
  })
  it('6桁以外の OTP は 400 を返す', async () => {
    const res = await app.request('/otp/claim', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: 'u1', otp: 'abc' }),
    }, env)
    expect(res.status).toBe(400)
  })
})
