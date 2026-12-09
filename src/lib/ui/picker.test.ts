import { describe, expect, it } from 'vitest'
import { pickableRiders } from './picker.js'

const makeRiders = () => Array.from({ length: 21 }, (_, i) => ({
  id: `r${i}`,
  number: (i + 1) * 10,
  name: `Rider ${i}`,
  isOverridden: false,
}))

describe('pickableRiders', () => {
  it('通常ライダーはゼッケン昇順', () => {
    const list = makeRiders().slice(0, 5).reverse()
    expect(pickableRiders(list).map((r) => r.number)).toEqual([10, 20, 30, 40, 50])
  })

  it('全ライダーを返し、手動上書き（代役）は先頭に並ぶ', () => {
    const list = makeRiders()
    list[20] = { ...list[20], number: 999, name: 'Replacement', isOverridden: true }
    const picked = pickableRiders(list)
    expect(picked).toHaveLength(21)
    expect(picked[0].id).toBe('r20')
    expect(picked[1].id).toBe('r0')
  })
})
