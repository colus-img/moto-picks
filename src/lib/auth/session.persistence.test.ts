import { describe, expect, it } from 'vitest'
import { Hono } from 'hono'
import { createAuthMiddleware, type AuthSessionData } from './session.js'

const app = new Hono<{ Variables: { session: AuthSessionData } }>()
app.use('*', createAuthMiddleware(() => 'test-secret-that-is-at-least-32-chars-long'))
app.get('/set', (c) => {
  c.get('session').userId = 'u1'
  return c.text('ok')
})
app.get('/get', (c) => c.text(c.get('session').userId ?? 'none'))

describe('createAuthMiddleware', () => {
  it('userId がリクエストをまたいで保持される', async () => {
    const first = await app.request('/set')
    expect(first.status).toBe(200)
    const cookies = first.headers.getSetCookie()
    expect(cookies.length).toBeGreaterThan(0)
    const cookie = cookies[cookies.length - 1].split(';')[0]
    expect(cookie.split('=')[0]).toBe('session')

    const second = await app.request('/get', { headers: { cookie } })
    expect(await second.text()).toBe('u1')
  })
})
