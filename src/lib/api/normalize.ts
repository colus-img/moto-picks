type SessionLike = { shortname?: string; type?: string; number?: number | null }
type RiderLike = { id: string; name: string; number?: number }

export function normalizeSessionKind(session: SessionLike): 'sprint' | 'race' | 'other' {
  const s = (session.shortname ?? '').toLowerCase()
  const t = (session.type ?? '').toLowerCase()
  if (s.includes('sprint') || t === 'spr' || t.includes('sprint')) return 'sprint'
  if (s.includes('race') || t === 'rac' || t.includes('race')) return 'race'
  return 'other'
}

export function normalizeRider(rider: RiderLike): { id: string; name: string; number: number } {
  return { id: rider.id, name: rider.name.trim(), number: rider.number ?? 0 }
}
