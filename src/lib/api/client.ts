import { z } from 'zod'
import type { Env } from '../../index.js'

const BASE = 'https://api.motogp.pulselive.com/motogp/v1'

export class MotoGPApiError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message)
    this.name = 'MotoGPApiError'
  }
}

const CACHE_PREFIX = 'motogp:'
const CB_KEY = 'motogp:circuit-breaker'

type CircuitState = { failures: number; until: number }

async function readCircuit(env: Env): Promise<CircuitState> {
  const raw = await env.CACHE.get(CB_KEY)
  if (!raw) return { failures: 0, until: 0 }
  try { return JSON.parse(raw) as CircuitState } catch { return { failures: 0, until: 0 } }
}

async function responseDetail(res: Response): Promise<string> {
  try {
    const text = await res.text()
    return text.length > 200 ? `${text.slice(0, 200)}...` : text
  } catch {
    return ''
  }
}

async function fetchJson(path: string): Promise<unknown> {
  let lastError: unknown
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`${BASE}${path}`, {
        headers: {
          Accept: 'application/json',
          'Accept-Language': 'en-US,en;q=0.9',
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Origin: 'https://www.motogp.com',
          Referer: 'https://www.motogp.com/',
        },
      })
      if (res.status === 429 || res.status >= 500) {
        const detail = await responseDetail(res)
        lastError = new Error(`HTTP ${res.status}${detail ? `: ${detail}` : ''}`)
        await new Promise((r) => setTimeout(r, 100 * (attempt + 1)))
        continue
      }
      if (!res.ok) {
        const detail = await responseDetail(res)
        throw new Error(`HTTP ${res.status}${detail ? `: ${detail}` : ''}`)
      }
      return await res.json()
    } catch (e) {
      lastError = e
    }
  }
  throw new MotoGPApiError(`fetch failed: ${path} (${String(lastError)})`, lastError)
}

export async function request<T>(
  env: Env,
  path: string,
  schema: z.ZodType<T>,
  opts: { ttl: number },
): Promise<T> {
  const key = `${CACHE_PREFIX}${path}`
  const cached = await env.CACHE.get(key)
  if (cached) {
    try { return schema.parse(JSON.parse(cached)) } catch { /* fall through */ }
  }

  const cb = await readCircuit(env)
  if (cb.until > Date.now()) {
    if (cached) {
      try { return schema.parse(JSON.parse(cached)) } catch (e) {
        throw new MotoGPApiError(`schema mismatch (cached): ${path}`, e)
      }
    }
    throw new MotoGPApiError(`circuit breaker open and no cached data: ${path}`)
  }

  try {
    const json = await fetchJson(path)
    const parsed = schema.parse(json)
    await env.CACHE.put(key, JSON.stringify(parsed), { expirationTtl: opts.ttl })
    await env.CACHE.put(CB_KEY, JSON.stringify({ failures: 0, until: 0 }))
    return parsed
  } catch (e) {
    const failures = cb.failures + 1
    const until = failures >= 3 ? Date.now() + 60_000 : 0
    await env.CACHE.put(CB_KEY, JSON.stringify({ failures, until }))
    if (cached) {
      try { return schema.parse(JSON.parse(cached)) } catch { /* fall through */ }
    }
    if (e instanceof z.ZodError) throw new MotoGPApiError(`schema mismatch: ${path}`, e)
    throw e instanceof MotoGPApiError ? e : new MotoGPApiError(`request failed: ${path}`, e)
  }
}
