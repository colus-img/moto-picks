import type { Env } from '../../index.js'
import { request } from './client.js'
import { liveTimingSchema } from './schemas.js'

export const getLiveTiming = (env: Env) =>
  request(env, '/timing-gateway/livetiming-lite', liveTimingSchema, { ttl: 60 })
