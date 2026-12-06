import { sqliteTable, text, integer, uniqueIndex } from 'drizzle-orm/sqlite-core'

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  isAnonymous: integer('is_anonymous', { mode: 'boolean' }).notNull().default(true),
  username: text('username').notNull(),
  createdAt: integer('created_at').notNull(),
  consentedAt: integer('consented_at'),
})

export const seasons = sqliteTable('seasons', {
  id: text('id').primaryKey(),
  year: integer('year').notNull(),
  isOverridden: integer('is_overridden', { mode: 'boolean' }).notNull().default(false),
})

export const events = sqliteTable('events', {
  id: text('id').primaryKey(),
  seasonId: text('season_id').notNull().references(() => seasons.id),
  name: text('name').notNull(),
  startDate: text('start_date').notNull(),
  circuitId: text('circuit_id').references(() => circuits.id),
  isOverridden: integer('is_overridden', { mode: 'boolean' }).notNull().default(false),
})

export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey(),
  eventId: text('event_id').notNull().references(() => events.id),
  kind: text('kind').notNull(),
  deadlineAt: text('deadline_at').notNull(),
  resultFinalizedAt: integer('result_finalized_at'),
  isOverridden: integer('is_overridden', { mode: 'boolean' }).notNull().default(false),
})

export const circuits = sqliteTable('circuits', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  characteristics: text('characteristics'),
})

export const riders = sqliteTable('riders', {
  id: text('id').primaryKey(),
  number: integer('number').notNull(),
  name: text('name').notNull(),
  teamId: text('team_id'),
  isAbsent: integer('is_absent', { mode: 'boolean' }).notNull().default(false),
  isOverridden: integer('is_overridden', { mode: 'boolean' }).notNull().default(false),
})

export const teams = sqliteTable('teams', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
})

export const predictions = sqliteTable('predictions', {
  userId: text('user_id').notNull().references(() => users.id),
  sessionId: text('session_id').notNull().references(() => sessions.id),
  firstRiderId: text('first_rider_id').notNull(),
  secondRiderId: text('second_rider_id').notNull(),
  thirdRiderId: text('third_rider_id').notNull(),
  updatedAt: integer('updated_at').notNull(),
  createdAt: integer('created_at').notNull().default(0),
}, (t) => [uniqueIndex('predictions_user_session_unique').on(t.userId, t.sessionId)])

export const predictionScores = sqliteTable('prediction_scores', {
  userId: text('user_id').notNull().references(() => users.id),
  sessionId: text('session_id').notNull().references(() => sessions.id),
  points: integer('points').notNull(),
  hitCount: integer('hit_count').notNull().default(0),
  updatedAt: integer('updated_at').notNull(),
}, (t) => [uniqueIndex('prediction_scores_user_session_unique').on(t.userId, t.sessionId)])

export const aiScores = sqliteTable('ai_scores', {
  sessionId: text('session_id').notNull().references(() => sessions.id),
  points: integer('points').notNull(),
  hitCount: integer('hit_count').notNull().default(0),
}, (t) => [uniqueIndex('ai_scores_session_unique').on(t.sessionId)])

export const raceResults = sqliteTable('race_results', {
  sessionId: text('session_id').notNull().references(() => sessions.id),
  riderId: text('rider_id').notNull().references(() => riders.id),
  position: integer('position').notNull(),
  basePoints: integer('base_points').notNull(),
  bonus: integer('bonus').notNull().default(0),
  awardedPoints: integer('awarded_points').notNull(),
}, (t) => [uniqueIndex('race_results_session_rider_unique').on(t.sessionId, t.riderId)])

export const userScores = sqliteTable('user_scores', {
  userId: text('user_id').notNull().references(() => users.id),
  totalPoints: integer('total_points').notNull().default(0),
}, (t) => [uniqueIndex('user_scores_user_unique').on(t.userId)])

export const aiPredictions = sqliteTable('ai_predictions', {
  sessionId: text('session_id').notNull().references(() => sessions.id),
  firstRiderId: text('first_rider_id').notNull(),
  secondRiderId: text('second_rider_id').notNull(),
  thirdRiderId: text('third_rider_id').notNull(),
  rationale: text('rationale'),
  status: text('status').notNull().default('draft'),
  publishedAt: integer('published_at'),
}, (t) => [uniqueIndex('ai_predictions_session_unique').on(t.sessionId)])

export const preRaceNotes = sqliteTable('pre_race_notes', {
  id: text('id').primaryKey(),
  eventId: text('event_id').notNull().references(() => events.id),
  kind: text('kind').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  isPublished: integer('is_published', { mode: 'boolean' }).notNull().default(false),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
})

export const adminAuditLogs = sqliteTable('admin_audit_logs', {
  id: text('id').primaryKey(),
  actorUserId: text('actor_user_id').notNull(),
  action: text('action').notNull(),
  targetType: text('target_type').notNull(),
  targetId: text('target_id'),
  detail: text('detail'),
  createdAt: integer('created_at').notNull(),
})

export const transferCodes = sqliteTable('transfer_codes', {
  userId: text('user_id').notNull().references(() => users.id),
  codeHash: text('code_hash').notNull(),
  expiresAt: integer('expires_at').notNull(),
  usedAt: integer('used_at'),
})
