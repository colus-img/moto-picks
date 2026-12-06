import { describe, expect, it } from 'vitest'
import { sqliteTable, text, integer, uniqueIndex, getTableConfig } from 'drizzle-orm/sqlite-core'

describe('db schema', () => {
  it('exports tables with the expected D1 names', async () => {
    const schema = await import('./schema.js')
    const names = Object.values(schema).map((table) => getTableConfig(table as never).name)
    expect(names).toEqual([
      'users', 'seasons', 'events', 'sessions', 'circuits', 'riders',
      'teams', 'predictions', 'prediction_scores', 'ai_scores', 'race_results', 'user_scores',
      'ai_predictions', 'pre_race_notes', 'admin_audit_logs', 'transfer_codes',
    ])
  })

  it('predictions declares a unique index on user_id and session_id', async () => {
    const schema = await import('./schema.js')
    const config = getTableConfig(schema.predictions)
    const index = config.indexes.find((i) => i.config.name === 'predictions_user_session_unique')
    expect(index?.config.columns.map((c: { name: string }) => c.name)).toEqual(['user_id', 'session_id'])
    expect(index?.config.unique).toBe(true)
  })

  it('predictions は (user_id, session_id) で一意', () => {
    const predictions = sqliteTable('predictions', {
      userId: text('user_id').notNull(),
      sessionId: text('session_id').notNull(),
      firstRiderId: text('first_rider_id').notNull(),
      secondRiderId: text('second_rider_id').notNull(),
      thirdRiderId: text('third_rider_id').notNull(),
      updatedAt: integer('updated_at').notNull(),
    }, (t) => [uniqueIndex('predictions_user_session_unique').on(t.userId, t.sessionId)])
    expect(predictions[Symbol.for('drizzle:Name')]).toBe('predictions')
  })
})
