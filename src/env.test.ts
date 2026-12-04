import { describe, expect, it } from 'vitest'
import type { Env } from './index.js'

describe('Env bindings', () => {
  it('DB と CACHE の型が宣言されている', () => {
    const env: Env = { DB: {} as Env['DB'], CACHE: {} as Env['CACHE'], AUTH_SECRET: 'test' }
    expect(env.DB).toBeDefined()
    expect(env.CACHE).toBeDefined()
    expect(env.AUTH_SECRET).toBeDefined()
  })
})
