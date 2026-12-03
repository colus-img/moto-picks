import { describe, expect, it, vi } from 'vitest'
import fixture from '../tests/fixtures/livetiming.json'

const liveMock = vi.hoisted(() => ({ getLiveTiming: vi.fn() }))
vi.mock('./lib/api/live.js', () => liveMock)

import app from './index.js'

describe('GET /fragments/live', () => {
  it('ライブ順位を HTML 断片で返す', async () => {
    liveMock.getLiveTiming.mockResolvedValueOnce(fixture)
    const res = await app.request('/fragments/live?race=1')
    const body = await res.text()
    expect(res.status).toBe(200)
    expect(body).not.toContain('<html')
    expect(body).toContain('<ol')
    expect(body).toContain('Brad BINDER')
  })

  it('空レスポンスはライブデータなしを返す', async () => {
    liveMock.getLiveTiming.mockResolvedValueOnce({ head: {}, rider: {} })
    const body = await (await app.request('/fragments/live?race=1')).text()
    expect(body).not.toContain('<html')
    expect(body).toContain('ライブデータなし')
  })

  it('取得失敗でもエラー画面にしない', async () => {
    liveMock.getLiveTiming.mockRejectedValueOnce(new Error('boom'))
    const body = await (await app.request('/fragments/live?race=1')).text()
    expect(body).toContain('ライブデータなし')
  })
})
