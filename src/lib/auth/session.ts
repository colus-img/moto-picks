import { CookieStore, sessionMiddleware } from 'hono-sessions'
import type { Env } from '../../index.js'

export type AuthSessionData = { userId?: string }

export function hashIp(ip: string): string {
  const bytes = new TextEncoder().encode(ip)
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (const b of bytes) {
    h1 = Math.imul(h1 ^ b, 0x01000193) >>> 0
    h2 = Math.imul(h2 ^ b, 0x85ebca6b) >>> 0
  }
  return (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).repeat(4)
}

export function createAuthMiddleware(getSecret: () => string) {
  const store = new CookieStore()
  return sessionMiddleware({
    store,
    encryptionKey: getSecret,
    expireAfterSeconds: 60 * 60 * 24 * 30,
    cookieOptions: {
      sameSite: 'Lax',
      path: '/',
      httpOnly: true,
      secure: true,
    },
  })
}
