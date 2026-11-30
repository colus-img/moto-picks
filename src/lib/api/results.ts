import type { Env } from '../../index.js'
import { request } from './client.js'
import {
  seasonArraySchema, eventArraySchema, categoryArraySchema, sessionArraySchema,
  classificationArraySchema,
} from './schemas.js'

export const getSeasons = (env: Env) =>
  request(env, '/results/seasons', seasonArraySchema, { ttl: 6 * 3600 })

export const getCategories = (env: Env, seasonId: string) =>
  request(env, `/results/categories?seasonUuid=${encodeURIComponent(seasonId)}`, categoryArraySchema, { ttl: 6 * 3600 })

export const getEvents = (env: Env, seasonId: string) =>
  request(env, `/results/events?seasonUuid=${encodeURIComponent(seasonId)}`, eventArraySchema, { ttl: 6 * 3600 })

export const getSessions = (env: Env, eventId: string, categoryId: string) =>
  request(env, `/results/sessions?eventUuid=${encodeURIComponent(eventId)}&categoryUuid=${encodeURIComponent(categoryId)}`, sessionArraySchema, { ttl: 3600 })

export const getClassification = (env: Env, sessionId: string, seasonYear: number) =>
  request(env, `/results/session/${encodeURIComponent(sessionId)}/classification?seasonYear=${seasonYear}&test=false`, classificationArraySchema, { ttl: 60 })
