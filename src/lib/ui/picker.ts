export interface PickableRider {
  id: string
  number: number
  name: string
  isOverridden?: boolean
}

export function pickableRiders<T extends PickableRider>(list: readonly T[]): T[] {
  return [...list].sort((a, b) =>
    Number(Boolean(b.isOverridden)) - Number(Boolean(a.isOverridden)) ||
    a.number - b.number ||
    a.id.localeCompare(b.id))
}
