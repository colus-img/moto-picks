import { Hono } from 'hono'
import type { Env } from '../index.js'
import { getDb } from '../../db/client.js'
import { ensureUser } from '../lib/auth/user.js'
import { issueOtp, claimOtp } from '../lib/auth/otp.js'
import { checkRate, recordFailure } from '../lib/auth/rateLimit.js'
import { hashIp } from '../lib/auth/session.js'
import type { AuthSessionData } from '../lib/auth/session.js'
import { verifyTurnstileToken } from '../lib/auth/turnstile.js'

const app = new Hono<{ Bindings: Env; Variables: { session: AuthSessionData } }>()

async function extractTurnstileToken(c: { req: { header: (n: string) => string | undefined; json: <T>() => Promise<T> } }) {
  const header = c.req.header('x-turnstile-token')
  if (header) return header
  try {
    const body = await c.req.json<{ turnstileToken?: string }>()
    return body?.turnstileToken
  } catch {
    return undefined
  }
}

app.post('/anonymous', async (c) => {
  const token = await extractTurnstileToken(c)
  if (!await verifyTurnstileToken(c.env, token, c.req.header('cf-connecting-ip'))) return c.text('turnstile failed', 403)
  const session = c.get('session')
  const user = await ensureUser(getDb(c.env), session)
  return c.json({ id: user.id, username: user.username })
})

app.post('/otp/issue', async (c) => {
  const token = await extractTurnstileToken(c)
  if (!await verifyTurnstileToken(c.env, token, c.req.header('cf-connecting-ip'))) return c.text('turnstile failed', 403)
  const session = c.get('session')
  if (!session.userId) return c.text('unauthorized', 401)
  const ip = hashIp(c.req.header('cf-connecting-ip') ?? 'unknown')
  if (!await checkRate(c.env, `otp:ip:${ip}`, 5, 900, 900)) return c.text('too many requests', 429)
  const otp = await issueOtp(getDb(c.env), session.userId)
  return c.json({ otp })
})

app.post('/otp/claim', async (c) => {
  let body: { id: string; otp: string }
  try {
    body = await c.req.json<{ id: string; otp: string }>()
  } catch {
    return c.text('invalid body', 400)
  }
  if (!body.id || !/^\d{6}$/.test(body.otp)) return c.text('invalid body', 400)
  const ip = hashIp(c.req.header('cf-connecting-ip') ?? 'unknown')
  if (!await checkRate(c.env, `otp:ip:${ip}`, 5, 900, 900)) return c.text('too many requests', 429)
  if (!await checkRate(c.env, `otp:id:${body.id}`, 5, 900, 900)) return c.text('too many requests', 429)
  const result = await claimOtp(getDb(c.env), body.id, body.otp)
  if (!result) {
    await recordFailure(c.env, `otp:ip:${ip}`, 900, 900)
    await recordFailure(c.env, `otp:id:${body.id}`, 900, 900)
    return c.text('invalid otp', 401)
  }
  const session = c.get('session')
  session.userId = result.userId
  return c.json({ userId: result.userId })
})

export default app
