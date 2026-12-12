import { describe, expect, it } from 'vitest'
import { cacheKey, kvUrl, normalizeEventName, pickNextEvent, matchPastEvent, SEED_TTL } from './bridge.mjs'

describe('bridge helpers', () => {
  it('初期投入のTTLは同期作業ができる長さ', () => {
    expect(SEED_TTL).toBeGreaterThan(3600)
  })

  it('cache key は motogp: プレフィックスを付ける', () => {
    expect(cacheKey('/results/seasons')).toBe('motogp:/results/seasons')
  })

  it('KV PUT URL は key をエンコードし expiration_ttl を付ける', () => {
    const url = kvUrl('account', 'ns', '/results/seasons', 60)
    expect(url).toBe('https://api.cloudflare.com/client/v4/accounts/account/storage/kv/namespaces/ns/values/motogp%3A%2Fresults%2Fseasons?expiration_ttl=60')
  })

  it('過去イベントの照合でアプリと同じトークンルールを使う', () => {
    const events = [
      { id: 'other', name: 'Grand Prix of Spain' },
      { id: 'target', name: 'Japan GP 2025' },
    ]
    expect(matchPastEvent(events, 'Grand Prix of Japan')?.id).toBe('target')
  })

  it('イベント名を正規化する', () => {
    expect(normalizeEventName('Grand Prix of Japan!')).toBe('grand prix of japan')
  })

  it('未来の直近イベントを選ぶ', () => {
    const now = Date.parse('2026-12-11T00:00:00Z')
    const events = [
      { id: 'past', dateStart: '2026-01-01T00:00:00Z' },
      { id: 'soon', dateStart: '2026-12-20T00:00:00Z' },
      { id: 'later', dateStart: '2027-01-10T00:00:00Z' },
    ]
    expect(pickNextEvent(events, now)).toBe(events[1])
  })
})
