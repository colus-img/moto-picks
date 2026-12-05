import { describe, expect, it, vi } from 'vitest'
import { claimOtp, issueOtp } from './otp.js'

function hash(otp: string): Promise<string> {
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(otp))
    .then((d) => Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, '0')).join(''))
}

function predicateValues(predicate: { queryChunks?: unknown[] }): string[] {
  const values: string[] = []
  const seen = new Set<unknown>()
  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object' || seen.has(node)) return
    seen.add(node)
    const obj = node as Record<string, unknown>
    if (typeof obj.value === 'string') values.push(obj.value)
    for (const key of ['queryChunks', 'chunks']) {
      if (Array.isArray(obj[key])) for (const chunk of obj[key] as unknown[]) walk(chunk)
    }
  }
  walk(predicate)
  return values
}

function makeDb(rows: Array<{ userId: string; codeHash: string; expiresAt: number; usedAt: number | null }>) {
  const updated: string[][] = []
  const db = {
    insert: vi.fn(() => ({ values: vi.fn(async () => undefined) })),
    select: vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(async () => rows) })) })),
    update: vi.fn(() => ({
      set: vi.fn((values: { usedAt: number }) => ({
        where: vi.fn(async (predicate: { queryChunks?: unknown[] }) => {
          const valuesUsed = predicateValues(predicate)
          updated.push(valuesUsed)
          for (const row of rows) {
            if (!row.usedAt && valuesUsed.includes(row.codeHash)) row.usedAt = values.usedAt
          }
        }),
      })),
    })),
  }
  return { db, rows, updated }
}

describe('otp', () => {
  it('発行したコードで claim できる', async () => {
    const otp = await issueOtp(makeDb([]).db as never, 'u1')
    const { db, rows } = makeDb([{ userId: 'u1', codeHash: await hash(otp), expiresAt: Date.now() + 60000, usedAt: null }])
    expect(await claimOtp(db as never, 'u1', otp)).toEqual({ userId: 'u1' })
  })
  it('誤ったコードは null', async () => {
    const { db } = makeDb([{ userId: 'u1', codeHash: await hash('111111'), expiresAt: Date.now() + 60000, usedAt: null }])
    expect(await claimOtp(db as never, 'u1', '000000')).toBeNull()
  })
  it('片方のコードを claim してもう片方は有効なまま', async () => {
    const first = '123456'
    const second = '654321'
    const { db, rows, updated } = makeDb([
      { userId: 'u1', codeHash: await hash(first), expiresAt: Date.now() + 60000, usedAt: null },
      { userId: 'u1', codeHash: await hash(second), expiresAt: Date.now() + 60000, usedAt: null },
    ])
    expect(await claimOtp(db as never, 'u1', first)).toEqual({ userId: 'u1' })
    expect(rows[0].usedAt).not.toBeNull()
    expect(rows[1].usedAt).toBeNull()
    expect(updated).toHaveLength(1)
    expect(updated[0]).toContain(await hash(first))
    expect(await claimOtp(db as never, 'u1', second)).toEqual({ userId: 'u1' })
  })
})
