import type { Env } from '../../index.js'
import { request } from './client.js'
import { riderArraySchema, teamArraySchema } from './schemas.js'

export const getRiders = (env: Env) =>
  request(env, '/riders', riderArraySchema, { ttl: 6 * 3600 })

export const getTeams = (env: Env, categoryId: string, seasonYear: number) =>
  request(env, `/teams?categoryUuid=${encodeURIComponent(categoryId)}&seasonYear=${seasonYear}`, teamArraySchema, { ttl: 6 * 3600 })

export const getEntry = (env: Env, eventId: string, categoryId: string) =>
  request(env, `/event/${encodeURIComponent(eventId)}/entry?categoryUuid=${encodeURIComponent(categoryId)}`, riderArraySchema, { ttl: 60 })
