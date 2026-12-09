import { describe, expect, it } from 'vitest'
import { Hono } from 'hono'
import { parseAdminUserIds, requireAdmin } from '../lib/auth/admin.js'
import type { AuthSessionData } from '../lib/auth/session.js'
import type { Env } from '../index.js'

const makeApp = () => {
  const app = new Hono<{ Bindings: Env; Variables: { session: AuthSessionData } }>()
  app.use('*', async (c, next) => {
    const userId = c.req.header('x-test-user')
    c.set('session', userId ? { userId } : {})
    await next()
  })
  app.use('/admin/*', requireAdmin)
  app.get('/admin/ping', (c) => c.text('ok'))
  return app
}

const env = (adminIds?: string) => ({ ADMIN_USER_IDS: adminIds } as unknown as Env)

describe('requireAdmin', () => {
  it('ADMIN_USER_IDS が空なら許可されない', async () => {
    const res = await makeApp().request('/admin/ping', { headers: { 'x-test-user': 'admin1' } }, env(''))
    expect(res.status).toBe(403)
  })

  it('セッションがなければ拒否される', async () => {
    const res = await makeApp().request('/admin/ping', {}, env('admin1'))
    expect(res.status).toBe(401)
  })

  it('許可リストが空ならセッションがなくても403', async () => {
    const res = await makeApp().request('/admin/ping', {}, env(''))
    expect(res.status).toBe(403)
  })

  it('許可リスト外のユーザーは403', async () => {
    const res = await makeApp().request('/admin/ping', { headers: { 'x-test-user': 'other' } }, env('admin1'))
    expect(res.status).toBe(403)
  })

  it('Hostがlocalhostでも許可リスト外は403', async () => {
    const res = await makeApp().request('http://localhost/admin/ping', { headers: { 'x-test-user': 'other' } }, env('admin1'))
    expect(res.status).toBe(403)
  })

  it('許可されたユーザーだけ200', async () => {
    const res = await makeApp().request('/admin/ping', { headers: { 'x-test-user': 'admin1' } }, env('admin1, admin2'))
    expect(res.status).toBe(200)
  })

  it('parseAdminUserIds はカンマ区切りをtrimして空要素を除く', () => {
    expect(parseAdminUserIds(' a, b ,, ')).toEqual(new Set(['a', 'b']))
    expect(parseAdminUserIds(undefined)).toEqual(new Set())
  })
})
