import type { Env } from '../index.js'
import { syncAll } from '../lib/sync/all.js'

export async function scheduled(_controller: ScheduledController, env: Env, _ctx: ExecutionContext): Promise<void> {
  const summary = await syncAll(env)
  console.log('[sync]', JSON.stringify(summary))
}

export default { scheduled }
