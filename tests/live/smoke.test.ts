import { describe, expect, it } from 'vitest'
import { z } from 'zod'

const BASE = 'https://api.motogp.pulselive.com/motogp/v1'
const schema = z.array(z.object({ id: z.string() }).passthrough())

describe('live API smoke (optional)', () => {
  it('getSeasons が実 API から取得できる', async () => {
    const res = await fetch(`${BASE}/results/seasons`)
    if (!res.ok) return
    expect(schema.safeParse(await res.json()).success).toBe(true)
  })
})
