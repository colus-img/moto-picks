import { describe, expect, it } from 'vitest'
import app from './index.js'

describe('GET /', () => {
  it('slm テンプレートから HTML を返す', async () => {
    const res = await app.request('/')
    expect(res.status).toBe(200)
    const body = await res.text()
    expect(body).toContain('<h1>')
    expect(body).toContain('<h1>MotoPicks</h1>')
    expect(body).toContain('<title>MotoPicks</title>')
    expect(body).toContain('htmx.org@2.0.11')
  })
})
