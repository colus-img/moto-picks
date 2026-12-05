import type { Env } from '../index.js'
import { syncAll } from '../lib/sync/all.js'
import { detectFinished } from '../lib/results/detect.js'

export async function scheduled(_controller: ScheduledController, env: Env, _ctx: ExecutionContext): Promise<void> {
  const minute = new Date().getUTCMinutes()
  const hour = new Date().getUTCHours()
  if (minute === 0 && hour === 3) {
    const summary = await syncAll(env)
    console.log('[sync]', JSON.stringify(summary))
  }
  await detectFinished(env)
}

export default { scheduled }
