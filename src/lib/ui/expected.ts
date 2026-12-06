import { calculateScore, type Pick } from '../scoring/points.js'

type Standing = { position: number; riderId: string }

export function expectedPoints(
  kind: 'sprint' | 'race',
  picks: readonly Pick[],
  standings: readonly Standing[],
): { points: number; hitCount: number } {
  return calculateScore(kind, picks, standings)
}
