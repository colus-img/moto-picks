import type { Env } from '../../index.js'
import { resolveTargets, type SyncTargets } from './targets.js'
import { syncSchedule } from './seasons.js'
import { syncRiders } from './riders.js'
import { syncHistory } from './history.js'
import type { SyncSummary } from './types.js'

export async function syncAll(env: Env): Promise<SyncSummary> {
  let targets: SyncTargets
  try {
    targets = await resolveTargets(env)
  } catch (e) {
    return [{ step: 'targets', ok: 0, failed: 1, error: String(e) }]
  }
  const summary: SyncSummary = []
  const steps: [string, () => Promise<SyncSummary>][] = [
    ['seasons', () => syncSchedule(env, targets)],
    ['riders', () => syncRiders(env, targets.nextEvent.id, targets.category.id, targets.current.year)],
    ['history', () => syncHistory(env, targets)],
  ]
  for (const [name, fn] of steps) {
    try { summary.push(...await fn()) }
    catch (e) { summary.push({ step: name, ok: 0, failed: 1, error: String(e) }) }
  }
  return summary
}
