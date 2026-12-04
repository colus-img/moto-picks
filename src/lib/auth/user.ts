import { eq } from 'drizzle-orm'
import { users } from '../../../db/schema.js'
import type { getDb } from '../../../db/client.js'
import type { AuthSessionData } from './session.js'

export type AppUser = {
  id: string
  username: string
  isAnonymous: boolean
  consentedAt: number | null
  createdAt: number
}

export async function ensureUser(
  db: ReturnType<typeof getDb>,
  session: AuthSessionData,
): Promise<AppUser> {
  if (session.userId) {
    const found = await db.select().from(users).where(eq(users.id, session.userId)).get()
    if (found) return found
  }
  const id = crypto.randomUUID().replaceAll('-', '').slice(0, 14)
  const username = `ライダー${Math.floor(1000 + Math.random() * 9000)}`
  const created: AppUser = {
    id,
    username,
    isAnonymous: true,
    consentedAt: null,
    createdAt: Date.now(),
  }
  await db.insert(users).values(created)
  session.userId = id
  return created
}
