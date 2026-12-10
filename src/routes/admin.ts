import { Hono } from 'hono'
import { desc } from 'drizzle-orm'
import type { Env } from '../index.js'
import { syncAll } from '../lib/sync/all.js'
import { recordAudit } from '../lib/auth/admin.js'
import type { AuthSessionData } from '../lib/auth/session.js'
import { getDb } from '../../db/client.js'
import { adminAuditLogs } from '../../db/schema.js'
import { render } from '../lib/render.js'
import layout from '../../views/layout.slm'
import adminPage from '../../views/pages/admin.slm'

const app = new Hono<{ Bindings: Env; Variables: { session: AuthSessionData } }>()

app.get('/', async (c) => {
  let audits: Array<typeof adminAuditLogs.$inferSelect> = []
  try {
    audits = await getDb(c.env).select().from(adminAuditLogs).orderBy(desc(adminAuditLogs.createdAt)).limit(20).all()
  } catch { audits = [] }
  return c.html(await render(adminPage, { audits }, layout))
})

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[ch] ?? ch)
}

app.post('/sync/run', async (c) => {
  const summary = await syncAll(c.env)
  const session = c.get('session') as AuthSessionData | undefined
  if (session?.userId) {
    await recordAudit(c.env, session.userId, 'sync.run', 'sync', null, { steps: summary.length })
  }
  const failed = summary.filter((s) => s.failed > 0)
  const message = failed.length === 0
    ? `同期が完了しました（${summary.length}ステップ）`
    : `同期に失敗しました: ${failed.map((s) => `${s.step}: ${s.error ?? 'error'}`).join(' / ')}`
  return c.html(`<p>${escapeHtml(message)}</p>`)
})

app.post('/sync', async (c) => {
  const summary = await syncAll(c.env)
  const session = c.get('session') as AuthSessionData | undefined
  if (session?.userId) {
    await recordAudit(c.env, session.userId, 'sync.run', 'sync', null, { steps: summary.length })
  }
  return c.json(summary)
})

export { app as adminRoutes }
export default app
