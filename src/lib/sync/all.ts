import type { Env } from '../../index.js'
import { syncSchedule } from './seasons.js'
import { syncRiders } from './riders.js'
import { syncHistory } from './history.js'
import type { SyncSummary } from './types.js'

const eventId: string = ''
const categoryId: string = ''

const skipped = (step: string): SyncSummary => [
  { step, ok: 0, failed: 0, error: 'skipped: no event/category id' },
]

export async function syncAll(env: Env): Promise<SyncSummary> {
  const summary: SyncSummary = []
  const steps: [string, () => Promise<SyncSummary>][] = [
    ['seasons', () => syncSchedule(env)],
    ['riders', () => eventId && categoryId
      ? syncRiders(env, eventId, categoryId, new Date().getUTCFullYear())
      : Promise.resolve(skipped('riders'))],
    ['history', () => eventId && categoryId
      ? syncHistory(env, eventId, categoryId)
      : Promise.resolve(skipped('history'))],
  ]
  for (const [name, fn] of steps) {
    try { summary.push(...await fn()) }
    catch (e) { summary.push({ step: name, ok: 0, failed: 1, error: String(e) }) }
  }
  return summary
}
