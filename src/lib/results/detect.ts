import { eq } from 'drizzle-orm'
import type { Env } from '../../index.js'
import { getDb } from '../../../db/client.js'
import { sessions } from '../../../db/schema.js'
import { getLiveTiming } from '../api/live.js'
import { resolveTargets, normalizeEventName } from '../sync/targets.js'
import { finalizeSession } from './finalize.js'

export async function detectFinished(env: Env): Promise<void> {
  let raw
  try {
    raw = await getLiveTiming(env)
  } catch {
    return
  }
  const status = raw.head.session_status_id ?? ''
  const short = (raw.head.session_shortname ?? '').toUpperCase()
  if (!status.toUpperCase().includes('F')) return
  if (short !== 'SPR' && short !== 'RAC') return

  try {
    const targets = await resolveTargets(env)
    const kind = short === 'SPR' ? 'sprint' : 'race'
    const event = targets.events.find(
      (e) => normalizeEventName(e.name) === normalizeEventName(raw.head.event_tv_name ?? ''),
    )
    if (!event) return
    const db = getDb(env)
    const rows = await db.select().from(sessions).where(eq(sessions.eventId, event.id))
    const target = rows.find((s) => s.kind === kind && s.resultFinalizedAt == null)
    if (!target) return
    await env.CACHE.put(`motogp:finalize:pending:${target.id}`, new Date().toISOString())
    await finalizeSession(env, target.id, targets.current.year)
  } catch {
    return
  }
}
