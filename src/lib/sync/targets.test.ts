import { describe, expect, it, vi } from 'vitest'
import { normalizeEventName, pickNextEvent, type EventRef } from './targets.js'

const ev = (id: string, name: string, dateStart: string): EventRef => ({
  id, name, dateStart, seasonId: 's1',
})

describe('normalizeEventName', () => {
  it('小文字化・記号除去・空白正規化する', () => {
    expect(normalizeEventName('  Grand Prix of Japan!  ')).toBe('grand prix of japan')
  })
})

describe('pickNextEvent', () => {
  it('未来イベントのうち最も近いものを選ぶ', () => {
    const events = [
      ev('past', 'Past GP', '2020-01-01T00:00:00Z'),
      ev('later', 'Later GP', '2026-06-01T00:00:00Z'),
      ev('next', 'Next GP', '2026-05-01T00:00:00Z'),
    ]
    expect(pickNextEvent(events, new Date('2026-01-01T00:00:00Z').getTime())?.id).toBe('next')
  })
  it('未来が無ければ最新の過去イベントを選ぶ', () => {
    const events = [
      ev('old', 'Old GP', '2024-01-01T00:00:00Z'),
      ev('new', 'New GP', '2025-01-01T00:00:00Z'),
    ]
    expect(pickNextEvent(events, new Date('2026-01-01T00:00:00Z').getTime())?.id).toBe('new')
  })
})
