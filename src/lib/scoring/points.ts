export type Pick = { position: 1 | 2 | 3; riderId: string }
export type ResultRow = { position: number; riderId: string }

const SPRINT = [12, 9, 7, 6, 5, 4, 3, 2, 1]
const RACE = [25, 20, 16, 13, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]

export function basePoints(kind: 'sprint' | 'race', position: number): number {
  const table = kind === 'sprint' ? SPRINT : RACE
  return table[position - 1] ?? 0
}

export function calculateScore(
  kind: 'sprint' | 'race',
  picks: readonly Pick[],
  results: readonly ResultRow[],
): { points: number; hitCount: number } {
  let points = 0
  let hitCount = 0
  for (const pick of picks) {
    const actual = results.find((r) => r.riderId === pick.riderId)
    const base = basePoints(kind, actual?.position ?? 99)
    const bonus = actual?.position === pick.position ? base : 0
    points += base + bonus
    if (bonus > 0) hitCount++
  }
  return { points, hitCount }
}
