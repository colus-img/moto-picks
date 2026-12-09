import type { Env } from '../../index.js'

export async function verifyTurnstileToken(
  env: Pick<Env, 'TURNSTILE_SECRET_KEY' | 'TURNSTILE_HOSTNAME' | 'TURNSTILE_ACTION'>,
  token: string | undefined,
  remoteIp?: string,
): Promise<boolean> {
  const secret = env.TURNSTILE_SECRET_KEY
  if (!secret) return true
  if (!token) return false
  try {
    const body = new URLSearchParams({ secret, response: token })
    if (remoteIp) body.set('remoteip', remoteIp)
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return false
    const data = await res.json() as { success?: boolean; hostname?: string; action?: string }
    if (data.success !== true) return false
    if (env.TURNSTILE_HOSTNAME && data.hostname !== env.TURNSTILE_HOSTNAME) return false
    if (env.TURNSTILE_ACTION && data.action !== env.TURNSTILE_ACTION) return false
    return true
  } catch {
    return false
  }
}
