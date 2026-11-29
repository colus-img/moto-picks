import { describe, expect, it } from 'vitest'
import app from './index.js'

describe('GET /fragments/live', () => {
  it('HTML 断片（ul）だけを返す', async () => {
    const res = await app.request('/fragments/live?race=1')
    expect(res.status).toBe(200)
    const body = await res.text()
    expect(body.startsWith('<ul')).toBe(true)
    expect(body).not.toContain('<html')
  })
})
