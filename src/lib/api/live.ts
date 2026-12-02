import type { Env } from '../../index.js'
import { request } from './client.js'
import { z } from 'zod'

const liveSchema = z.array(z.object({ position: z.number(), riderId: z.string() }).passthrough())

export const getLiveTiming = (env: Env) =>
  request(env, '/timing-gateway/livetiming-lite', liveSchema, { ttl: 60 })
