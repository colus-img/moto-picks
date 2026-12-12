import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const API_BASE = 'https://api.motogp.pulselive.com/motogp/v1'
const CF_BASE = 'https://api.cloudflare.com/client/v4/accounts'
export const SEED_TTL = 21600

const HEADERS = {
  Accept: 'application/json',
  'Accept-Language': 'en-US,en;q=0.9',
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
}

export const cacheKey = (path) => `motogp:${path}`

export const kvUrl = (accountId, namespaceId, path, ttl) =>
  `${CF_BASE}/${encodeURIComponent(accountId)}/storage/kv/namespaces/${encodeURIComponent(namespaceId)}` +
  `/values/${encodeURIComponent(cacheKey(path))}?expiration_ttl=${ttl}`

const withDateStart = (event) => ({ ...event, dateStart: event.dateStart ?? event.date_start })

const GENERIC_TOKENS = new Set(['grand', 'prix', 'gp', 'of', 'the', 'and'])
const significantTokens = (name) => normalizeEventName(name).split(' ').filter((t) => t.length > 2 && !GENERIC_TOKENS.has(t))

export function matchPastEvent(candidateEvents, targetName) {
  const target = normalizeEventName(targetName)
  const exact = candidateEvents.find((e) => normalizeEventName(e.name) === target)
  if (exact) return exact
  const tokens = significantTokens(target)
  if (tokens.length === 0) return undefined
  return candidateEvents.find((e) => {
    const name = significantTokens(e.name)
    return tokens.some((t) => name.includes(t))
  })
}

export function normalizeEventName(name) {
  return String(name ?? '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()
}

export function pickNextEvent(events, now = Date.now()) {
  const valid = events.filter((e) => e.dateStart && !Number.isNaN(new Date(e.dateStart).getTime()))
  const future = valid
    .filter((e) => new Date(e.dateStart).getTime() >= now)
    .sort((a, b) => new Date(a.dateStart).getTime() - new Date(b.dateStart).getTime())
  if (future[0]) return future[0]
  return valid.sort((a, b) => new Date(b.dateStart).getTime() - new Date(a.dateStart).getTime())[0]
}

function readConfig() {
  const dir = join(homedir(), '.config', 'motogp-bridge')
  const accountId = readFileSync(join(dir, 'account-id'), 'utf8').trim()
  const token = readFileSync(join(dir, 'token'), 'utf8').trim()
  const toml = readFileSync('wrangler.toml', 'utf8')
  const namespaceId = toml.match(/\[\[kv_namespaces\]\][\s\S]*?id\s*=\s*"([^"]+)"/)?.[1]
  const databaseId = toml.match(/database_id\s*=\s*"([^"]+)"/)?.[1]
  if (!accountId || !token || !namespaceId || !databaseId) throw new Error('bridge config incomplete')
  return { accountId, token, namespaceId, databaseId }
}

async function getJson(path) {
  const res = await fetch(`${API_BASE}${path}`, { headers: HEADERS })
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`HTTP ${res.status}: ${body.slice(0, 160)}`)
  }
  return res.json()
}

async function putKv(config, path, value, ttl) {
  const res = await fetch(kvUrl(config.accountId, config.namespaceId, path, ttl), {
    method: 'PUT',
    headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  })
  if (!res.ok) throw new Error(`KV PUT failed ${path}: ${res.status} ${(await res.text()).slice(0, 160)}`)
}

async function cache(config, path, ttl) {
  const value = await getJson(path)
  await putKv(config, path, value, ttl)
  console.log(`cached ${path} (${ttl}s)`)
  return value
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms))

async function seed(config) {
  const seasons = await cache(config, '/results/seasons', SEED_TTL)
  const currentYear = new Date().getUTCFullYear()
  const current = seasons.find((s) => s.year === currentYear) ?? seasons[0]
  if (!current) throw new Error('no current season')

  const years = [current.year, current.year - 1, current.year - 2, current.year - 3]
  const data = new Map()
  for (const year of years) {
    const season = seasons.find((s) => s.year === year)
    if (!season) continue
    const categories = await cache(config, `/results/categories?seasonUuid=${encodeURIComponent(season.id)}`, SEED_TTL)
    const events = (await cache(config, `/results/events?seasonUuid=${encodeURIComponent(season.id)}`, SEED_TTL)).map(withDateStart)
    const category = categories.find((c) => String(c.name ?? '').toLowerCase().includes('motogp')) ?? categories[0]
    data.set(year, { season, categories, events, category })
    await delay(200)
  }

  const currentData = data.get(current.year)
  const nextEvent = pickNextEvent(currentData.events)
  if (!nextEvent) throw new Error('no next event')

  await cache(config, '/riders', SEED_TTL)
  const yearCategories = await cache(config, `/categories?seasonYear=${current.year}`, SEED_TTL)
  const yearCategory = yearCategories.find((c) => String(c.name ?? '').toLowerCase().includes('motogp')) ?? yearCategories[0]
  if (yearCategory) {
    await cache(config, `/teams?categoryUuid=${encodeURIComponent(yearCategory.id)}&seasonYear=${current.year}`, SEED_TTL)
  }

  const currentSessions = []
  for (const event of currentData.events) {
    if (event.test === true) continue
    const sessions = await cache(config,
      `/results/sessions?eventUuid=${encodeURIComponent(event.id)}&categoryUuid=${encodeURIComponent(currentData.category.id)}`, SEED_TTL)
    currentSessions.push(...sessions.map((s) => ({ session: s, year: current.year })))
    await delay(200)
  }

  for (const [year, item] of data) {
    if (year === current.year) continue
    const matched = matchPastEvent(item.events, nextEvent.name)
    if (!matched || matched.test === true || !item.category) continue
    const sessions = await cache(config,
      `/results/sessions?eventUuid=${encodeURIComponent(matched.id)}&categoryUuid=${encodeURIComponent(item.category.id)}`, SEED_TTL)
    currentSessions.push(...sessions.map((s) => ({ session: s, year })))
    await delay(200)
  }

  for (const { session, year } of currentSessions) {
    try {
      await cache(config,
        `/results/session/${encodeURIComponent(session.id)}/classification?seasonYear=${year}&test=false`, SEED_TTL)
    } catch (e) {
      console.log(`skip classification ${session.id}: ${String(e).slice(0, 120)}`)
    }
    await delay(200)
  }
  console.log('seed done — open /admin and press the sync button')
}

async function refreshClassifications(config) {
  const res = await fetch(`${CF_BASE}/${encodeURIComponent(config.accountId)}/d1/database/${encodeURIComponent(config.databaseId)}/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sql: 'SELECT id FROM sessions WHERE result_finalized_at IS NULL AND deadline_at <= ? ORDER BY deadline_at DESC LIMIT 20',
      params: [new Date().toISOString()],
    }),
  })
  if (!res.ok) throw new Error(`D1 query failed: ${res.status}`)
  const json = await res.json()
  const rows = json?.result?.[0]?.results ?? []
  for (const row of rows) {
    await cache(config,
      `/results/session/${encodeURIComponent(row.id)}/classification?seasonYear=${new Date().getUTCFullYear()}&test=false`, 60)
  }
}

async function live(config, intervalMs) {
  let count = 0
  while (true) {
    try {
      await cache(config, '/timing-gateway/livetiming-lite', 60)
      count++
      if (count % 6 === 1) await refreshClassifications(config)
    } catch (e) {
      console.error(String(e))
    }
    await delay(intervalMs)
  }
}

if (process.argv[1]?.endsWith('bridge.mjs')) {
  const mode = process.argv[2] ?? 'seed'
  const config = readConfig()
  if (mode === 'seed') await seed(config)
  else if (mode === 'live') await live(config, Number.parseInt(process.argv[3] ?? '10000', 10))
  else throw new Error(`unknown mode: ${mode}`)
}
