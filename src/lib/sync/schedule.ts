export type SessionKind = 'sprint' | 'race' | 'other'

const FIVE_MINUTES_MS = 5 * 60 * 1000

export function calculateDeadline(kind: SessionKind, startUtc: string): string | null {
  if (kind === 'other') return null
  const ms = new Date(startUtc).getTime()
  if (Number.isNaN(ms)) return null
  if (kind === 'sprint') return new Date(ms).toISOString().replace(/\.000Z$/, 'Z')
  return new Date(ms - FIVE_MINUTES_MS).toISOString().replace(/\.000Z$/, 'Z')
}
