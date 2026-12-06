import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import type { Env } from '../index.js'
import { getDb } from '../../db/client.js'
import { users, userScores, predictionScores, aiScores, aiPredictions } from '../../db/schema.js'
import { render } from '../lib/render.js'
import layout from '../../views/layout.slm'
import rankingPage from '../../views/pages/ranking.slm'
import mePage from '../../views/pages/me.slm'
import type { AuthSessionData } from '../lib/auth/session.js'

const app = new Hono<{ Bindings: Env; Variables: { session: AuthSessionData } }>()

app.get('/ranking', async (c) => {
  const db = getDb(c.env)
  const scoreRows = await db.select().from(userScores).all()
  const userRows = await db.select().from(users).all()
  const nameById = new Map(userRows.map((u) => [u.id, u.username]))
  const sorted = scoreRows
    .map((s) => ({ username: nameById.get(s.userId) ?? '名無し', totalPoints: s.totalPoints }))
    .sort((a, b) => b.totalPoints - a.totalPoints || a.username.localeCompare(b.username))
    .slice(0, 50)

  let rank = 1
  let prev: number | null = null
  const rows = sorted.map((row, i) => {
    if (prev !== null && row.totalPoints !== prev) rank = i + 1
    prev = row.totalPoints
    return { rank, username: row.username, totalPoints: row.totalPoints }
  })

  const session = c.get('session')
  let compare: Array<{ sessionId: string; points: number; aiPoints: number; result: string }> = []
  if (session?.userId) {
    const mine = await db.select().from(predictionScores).where(eq(predictionScores.userId, session.userId)).all()
    const aiRows = await db.select().from(aiScores).all()
    const publishedAi = await db.select().from(aiPredictions).where(eq(aiPredictions.status, 'published')).all()
    const publishedIds = new Set(publishedAi.filter((a) => a.status === 'published').map((a) => a.sessionId))
    const aiBySession = new Map(aiRows.filter((a) => publishedIds.has(a.sessionId)).map((a) => [a.sessionId, a.points]))
    compare = mine
      .filter((s) => aiBySession.has(s.sessionId))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 5)
      .map((s) => {
        const aiPoints = aiBySession.get(s.sessionId)!
        return {
          sessionId: s.sessionId,
          points: s.points,
          aiPoints,
          result: s.points > aiPoints ? '勝ち' : s.points < aiPoints ? '負け' : '引き分け',
        }
      })
  }

  return c.html(await render(rankingPage, { rows, compare }, layout))
})

app.get('/me', async (c) => {
  const session = c.get('session')
  if (!session?.userId) {
    return c.html(await render(mePage, { user: null }, layout))
  }
  const db = getDb(c.env)
  const user = await db.select().from(users).where(eq(users.id, session.userId)).get()
  if (!user) {
    return c.html(await render(mePage, { user: null }, layout))
  }
  const score = await db.select().from(userScores).where(eq(userScores.userId, session.userId)).get()
  const myScores = await db.select().from(predictionScores).where(eq(predictionScores.userId, session.userId)).all()
  return c.html(await render(mePage, {
    user: {
      id: user.id,
      username: user.username,
      totalPoints: score?.totalPoints ?? 0,
      hitCount: myScores.reduce((sum, s) => sum + s.hitCount, 0),
    },
  }, layout))
})

export default app
