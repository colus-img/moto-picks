import { Hono } from 'hono'
import { desc, eq } from 'drizzle-orm'
import type { Env } from '../index.js'
import { getDb } from '../../db/client.js'
import { userScores, users, predictionScores } from '../../db/schema.js'
import type { AuthSessionData } from '../lib/auth/session.js'

const app = new Hono<{ Bindings: Env; Variables: { session: AuthSessionData } }>()

app.get('/ranking', async (c) => {
  const page = Math.max(1, Number(c.req.query('page') ?? 1))
  const limit = Math.min(100, Math.max(1, Number(c.req.query('limit') ?? 20)))
  const rows = await getDb(c.env).select({
    username: users.username, totalPoints: userScores.totalPoints,
  }).from(userScores).innerJoin(users, eq(userScores.userId, users.id))
    .orderBy(desc(userScores.totalPoints), users.username).limit(limit).offset((page - 1) * limit)

  let rank = 1
  let prev: number | null = null
  const ranking = rows.map((row, i) => {
    if (prev !== null && row.totalPoints !== prev) rank = i + 1
    prev = row.totalPoints
    return { rank, username: row.username, totalPoints: row.totalPoints }
  })
  return c.json({ ranking })
})

app.get('/me/rank', async (c) => {
  const session = c.get('session')
  if (!session.userId) return c.text('unauthorized', 401)
  const db = getDb(c.env)
  const mine = await db.select().from(userScores).where(eq(userScores.userId, session.userId)).get()
  if (!mine) return c.json({ rank: null, totalPoints: 0, hitCount: 0 })
  const all = await db.select({
    username: users.username, totalPoints: userScores.totalPoints,
  }).from(userScores).innerJoin(users, eq(userScores.userId, users.id))
    .orderBy(desc(userScores.totalPoints), users.username)
  const rank = all.findIndex((s) => s.totalPoints === mine.totalPoints) + 1
  const scores = await db.select().from(predictionScores).where(eq(predictionScores.userId, session.userId))
  return c.json({
    rank: rank || null,
    totalPoints: mine.totalPoints,
    hitCount: scores.reduce((sum, s) => sum + s.hitCount, 0),
  })
})

export default app
