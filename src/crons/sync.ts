import type { Env } from '../index.js'
import { syncSchedule } from '../lib/sync/seasons.js'

export default {
  async scheduled(_controller: ScheduledController, env: Env, _ctx: ExecutionContext): Promise<void> {
    const summary = await syncSchedule(env)
    console.log('[sync]', JSON.stringify(summary))
  },
}
