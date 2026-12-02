import type { Env } from '../../index.js'
import { syncSchedule } from './seasons.js'
import { syncRiders } from './riders.js'
import { syncHistory } from './history.js'
import type { SyncSummary } from './types.js'

export async function syncAll(env: Env): Promise<SyncSummary> {
  const summary: SyncSummary = []
  const steps = [
    ['seasons', () => syncSchedule(env)],
    ['riders', () => syncRiders(env, '', '', new Date().getUTCFullYear())],
    ['history', () => syncHistory(env, '', '')],
  ] as const
  for (const [name, fn] of steps) {
    try { summary.push(...await fn()) }
    catch (e) { summary.push({ step: name, ok: 0, failed: 1, error: String(e) }) }
  }
  return summary
}
