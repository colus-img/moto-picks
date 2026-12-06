import type { Env } from '../../index.js'

export async function verifyTurnstileToken(
  env: Pick<Env, 'TURNSTILE_SECRET_KEY'>,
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
    })
    if (!res.ok) return false
    const data = await res.json() as { success?: boolean }
    return data.success === true
  } catch {
    return false
  }
}
