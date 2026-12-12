import { z } from 'zod'

export const seasonSchema = z.object({ id: z.string(), year: z.number() }).passthrough()
export const eventSchema = z.object({
  id: z.string(),
  name: z.string(),
  dateStart: z.string().optional(),
  date_start: z.string().optional(),
}).passthrough().transform((e) => ({ ...e, dateStart: e.dateStart ?? e.date_start }))
export const categorySchema = z.object({ id: z.string(), name: z.string() }).passthrough()
export const sessionSchema = z.object({
  id: z.string(),
  type: z.string().optional(),
  number: z.number().nullable().optional(),
  shortname: z.string().optional(),
  dateStart: z.string().optional(),
  date_start: z.string().optional(),
  date: z.string().optional(),
}).passthrough().transform((s) => ({
  ...s,
  dateStart: s.dateStart ?? s.date_start ?? s.date,
  shortname: s.shortname ?? (s.type === 'FP' && s.number != null ? `FP${s.number}` : s.type),
}))
export const classificationItemSchema = z.object({
  position: z.number(),
  rider: z.object({ id: z.string(), name: z.string(), number: z.number().optional() }).passthrough(),
  points: z.number().optional(),
}).passthrough()
export const riderSchema = z.object({
  id: z.string(),
  name: z.string(),
  surname: z.string().optional(),
  number: z.number().optional(),
}).passthrough().transform((r) => ({
  ...r,
  name: r.surname ? `${r.name} ${r.surname}`.trim() : r.name,
}))
export const teamSchema = z.object({ id: z.string(), name: z.string() }).passthrough()

export const seasonArraySchema = z.array(seasonSchema)
export const eventArraySchema = z.array(eventSchema)
export const categoryArraySchema = z.array(categorySchema)
export const sessionArraySchema = z.array(sessionSchema)
export const classificationArraySchema = z.array(classificationItemSchema)
export const riderArraySchema = z.array(riderSchema)
export const teamArraySchema = z.array(teamSchema)

const liveRiderSchema = z.object({
  order: z.number().optional(),
  rider_id: z.number().or(z.string()).optional(),
  rider_number: z.string().or(z.number()).optional(),
  pos: z.number().optional(),
  rider_shortname: z.string().optional(),
  rider_name: z.string().optional(),
  rider_surname: z.string().optional(),
  gap_first: z.string().optional(),
  num_lap: z.number().optional(),
}).passthrough()

export const liveTimingSchema = z.object({
  head: z.object({
    circuit_name: z.string().optional(),
    event_tv_name: z.string().optional(),
    session_shortname: z.string().optional(),
    session_status_id: z.string().optional(),
    session_status_name: z.string().optional(),
    date_formated: z.string().optional(),
  }).passthrough(),
  rider: z.record(z.string(), liveRiderSchema).optional(),
}).passthrough()

export type LiveTiming = z.infer<typeof liveTimingSchema>
