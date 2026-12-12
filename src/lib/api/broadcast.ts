import type { Env } from '../../index.js'
import { request } from './client.js'
import { riderArraySchema, teamArraySchema, categoryArraySchema } from './schemas.js'

export const getRiders = (env: Env) =>
  request(env, '/riders', riderArraySchema, { ttl: 6 * 3600 })

export const getTeams = (env: Env, categoryId: string, seasonYear: number) =>
  request(env, `/teams?categoryUuid=${encodeURIComponent(categoryId)}&seasonYear=${seasonYear}`, teamArraySchema, { ttl: 6 * 3600 })

// /teams expects the category UUID from /categories?seasonYear=, which differs
// from the one returned by /results/categories?seasonUuid=.
export async function getTeamsByYear(env: Env, seasonYear: number) {
  const categories = await request(env, `/categories?seasonYear=${seasonYear}`, categoryArraySchema, { ttl: 6 * 3600 })
  const category = categories.find((c) => c.name.toLowerCase().includes('motogp')) ?? categories[0]
  if (!category) return []
  return getTeams(env, category.id, seasonYear)
}

export const getEntry = (env: Env, eventId: string, categoryId: string) =>
  request(env, `/event/${encodeURIComponent(eventId)}/entry?categoryUuid=${encodeURIComponent(categoryId)}`, riderArraySchema, { ttl: 60 })
