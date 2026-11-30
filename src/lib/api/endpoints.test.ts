import { describe, expect, it, vi } from 'vitest'
import { normalizeSessionKind, normalizeRider } from './normalize.js'

describe('normalizeSessionKind', () => {
  it('shortname から sprint を判別する', () => {
    expect(normalizeSessionKind({ shortname: 'Sprint', type: 'race' })).toBe('sprint')
  })
  it('type から race を判別する', () => {
    expect(normalizeSessionKind({ shortname: 'Race', type: 'race' })).toBe('race')
  })
  it('該当なしは other', () => {
    expect(normalizeSessionKind({ shortname: 'FP1', type: 'practice' })).toBe('other')
  })
})

describe('normalizeRider', () => {
  it('名前をトリムし番号を number にマップする', () => {
    expect(normalizeRider({ id: 'r1', name: '  Rider A  ', number: 93 })).toEqual({
      id: 'r1', name: 'Rider A', number: 93,
    })
  })
})
