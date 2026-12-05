import { and, eq, isNull } from 'drizzle-orm'
import { transferCodes } from '../../../db/schema.js'
import type { getDb } from '../../../db/client.js'

const TTL_MS = 5 * 60 * 1000

async function sha256(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export async function issueOtp(db: ReturnType<typeof getDb>, userId: string): Promise<string> {
  const otp = String(Math.floor(100000 + Math.random() * 900000))
  await db.insert(transferCodes).values({
    userId,
    codeHash: await sha256(otp),
    expiresAt: Date.now() + TTL_MS,
    usedAt: null,
  })
  return otp
}

export async function claimOtp(
  db: ReturnType<typeof getDb>,
  id: string,
  otp: string,
): Promise<{ userId: string } | null> {
  const rows = await db
    .select()
    .from(transferCodes)
    .where(eq(transferCodes.userId, id))
  const now = Date.now()
  const hash = await sha256(otp)
  for (const row of rows) {
    if (row.usedAt || row.expiresAt < now || row.codeHash !== hash) continue
    await db
      .update(transferCodes)
      .set({ usedAt: now })
      .where(and(eq(transferCodes.userId, id), eq(transferCodes.codeHash, hash), isNull(transferCodes.usedAt)))
    return { userId: row.userId }
  }
  return null
}
