import type { Env } from '../../index.js'

export async function checkRate(
  env: Env,
  key: string,
  max: number,
  _windowSec: number,
  _lockSec: number,
): Promise<boolean> {
  const lockKey = `${key}:lock`
  if (await env.CACHE.get(lockKey)) return false
  const raw = await env.CACHE.get(key)
  const count = raw ? Number(raw) : 0
  return count < max
}

export async function recordFailure(env: Env, key: string, lockSec: number): Promise<void> {
  const raw = await env.CACHE.get(key)
  const count = raw ? Number(raw) + 1 : 1
  await env.CACHE.put(key, String(count), { expirationTtl: 900 })
  if (count >= 5) await env.CACHE.put(`${key}:lock`, '1', { expirationTtl: lockSec })
}
