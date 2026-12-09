import type { MiddlewareHandler } from 'hono'
import type { Env } from '../../index.js'
import type { AuthSessionData } from './session.js'
import { getDb } from '../../../db/client.js'
import { adminAuditLogs } from '../../../db/schema.js'

export function parseAdminUserIds(raw: string | undefined): Set<string> {
  if (!raw) return new Set()
  return new Set(raw.split(',').map((s) => s.trim()).filter(Boolean))
}

export const requireAdmin: MiddlewareHandler<{ Bindings: Env; Variables: { session: AuthSessionData } }> = async (c, next) => {
  const allowed = parseAdminUserIds(c.env?.ADMIN_USER_IDS)
  if (allowed.size === 0) return c.text('forbidden', 403)
  const session = c.get('session') as AuthSessionData | undefined
  if (!session?.userId) return c.text('unauthorized', 401)
  if (!allowed.has(session.userId)) return c.text('forbidden', 403)
  await next()
}

export async function recordAudit(
  env: Env,
  actorUserId: string,
  action: string,
  targetType: string,
  targetId?: string | null,
  detail?: Record<string, unknown>,
): Promise<void> {
  await getDb(env).insert(adminAuditLogs).values({
    id: crypto.randomUUID(),
    actorUserId,
    action,
    targetType,
    targetId: targetId ?? null,
    detail: detail ? JSON.stringify(detail) : null,
    createdAt: Date.now(),
  })
}
