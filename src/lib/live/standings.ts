import type { LiveTiming } from '../api/schemas.js'

export type LiveStanding = {
  position: number
  riderId: string
  number: string
  name: string
  shortname: string
  gap: string
  laps: number
}

export type LiveHeader = {
  session: string
  circuit: string
  status: string
  date: string
  race: string
}

export function normalizeLiveTiming(raw: LiveTiming): LiveStanding[] {
  const riders = Object.values(raw.rider ?? {})
  return riders
    .map((r) => {
      const fullName = `${r.rider_name ?? ''} ${r.rider_surname ?? ''}`.trim()
      return {
        position: r.pos ?? r.order ?? 0,
        riderId: r.rider_id === undefined ? '' : String(r.rider_id),
        number: r.rider_number === undefined ? '' : String(r.rider_number),
        name: fullName || r.rider_shortname || '',
        shortname: r.rider_shortname ?? '',
        gap: r.gap_first ?? '',
        laps: r.num_lap ?? 0,
      }
    })
    .filter((s) => s.position > 0 && s.riderId !== '')
    .sort((a, b) => a.position - b.position)
}

export function liveHeader(raw: LiveTiming | undefined, race: string): LiveHeader {
  const head = raw?.head
  return {
    session: head?.session_shortname || '—',
    circuit: head?.circuit_name || '—',
    status: head?.session_status_name || '—',
    date: head?.date_formated || '—',
    race,
  }
}
