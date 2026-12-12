import { describe, expect, it } from 'vitest'
import { render } from '../lib/render.js'
import layout from '../../views/layout.slm'
import masterPage from '../../views/pages/admin-master.slm'
import preRacePage from '../../views/pages/admin-pre-race.slm'
import adminPage from '../../views/pages/admin.slm'

const evilScript = '"><script>alert(1)</script>'
const evilImg = "'><img src=x onerror=alert(1)>"

describe('admin views XSS', () => {
  it('マスタ画面: 悪意ある名前が属性/テキストからブレイクアウトしない', async () => {
    const html = await render(masterPage, {
      circuits: [{ id: 'c1', name: evilScript, characteristics: evilImg }],
      events: [{ id: 'e1', name: evilScript, startDate: '2026-05-01', circuitId: 'c1' }],
      sessions: [{ id: 's1', kind: 'race', deadlineAt: '2026-05-03' }],
      riders: [{ id: 'r1', number: 1, name: evilImg, isAbsent: false }],
      teams: [{ id: 't1', name: evilScript }],
    }, layout)
    expect(html).not.toContain('<script>alert')
    expect(html).not.toContain('<img src=x')
    expect(html).toContain('&lt;script&gt;')
  })

  it('事前データ画面: メモ本文とタイトルがエスケープされる', async () => {
    const html = await render(preRacePage, {
      notes: [{ id: 'n1', title: evilScript, body: evilImg, kind: 'alert', isPublished: false }],
      riders: [{ id: 'r1', name: evilImg }],
      events: [{ id: 'e1', name: evilScript }],
      sessions: [{ id: 's1', kind: 'race' }],
      aiPredictions: [{ sessionId: 's1', status: 'draft' }],
    }, layout)
    expect(html).not.toContain('<script>alert')
    expect(html).not.toContain('<img src=x')
    expect(html).toContain('&lt;script&gt;')
  })

  it('管理トップ: 同期ボタンがある', async () => {
    const html = await render(adminPage, { audits: [] }, layout)
    expect(html).toContain('hx-post="/admin/sync/run"')
    expect(html).toContain('id="sync-result"')
    expect(html).toContain('同期中...')
  })

  it('管理トップ: 監査ログの操作者がエスケープされる', async () => {
    const html = await render(adminPage, {
      audits: [{ createdAt: 1, action: evilScript, targetType: 'session', targetId: 's1', actorUserId: evilImg }],
    }, layout)
    expect(html).not.toContain('<script>alert')
    expect(html).not.toContain('<img src=x')
  })
})
