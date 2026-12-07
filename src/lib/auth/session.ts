import type { Context, Next } from 'hono'
import { CookieStore, sessionMiddleware } from 'hono-sessions'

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
  const middleware = sessionMiddleware({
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

  // hono-sessions stores data via Session#get/#set (inside cache._data), not as
  // plain properties. Expose a `userId` accessor so route code keeps working
  // while mutations are actually persisted into the session cookie.
  return async (c: Context, next: Next) => {
    await middleware(c, async () => {
      const real = c.get('session') as unknown as {
        get: (key: string) => unknown
        set: (key: string, value: unknown) => void
        forget?: (key: string) => void
      }
      const proxy: AuthSessionData = {
        get userId() {
          return (real.get('userId') as string | undefined) ?? undefined
        },
        set userId(value: string | undefined) {
          if (value === undefined) real.forget?.('userId')
          else real.set('userId', value)
        },
      }
      c.set('session', proxy)
      await next()
    })
  }
}
