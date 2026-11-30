import { z } from 'zod'

export const seasonSchema = z.object({ id: z.string(), year: z.number() }).passthrough()
export const eventSchema = z.object({
  id: z.string(),
  name: z.string(),
  dateStart: z.string().optional(),
}).passthrough()
export const categorySchema = z.object({ id: z.string(), name: z.string() }).passthrough()
export const sessionSchema = z.object({
  id: z.string(),
  type: z.string().optional(),
  shortname: z.string().optional(),
  dateStart: z.string().optional(),
}).passthrough()
export const classificationItemSchema = z.object({
  position: z.number(),
  rider: z.object({ id: z.string(), name: z.string(), number: z.number().optional() }).passthrough(),
  points: z.number().optional(),
}).passthrough()
export const riderSchema = z.object({
  id: z.string(),
  name: z.string(),
  number: z.number().optional(),
}).passthrough()
export const teamSchema = z.object({ id: z.string(), name: z.string() }).passthrough()

export const seasonArraySchema = z.array(seasonSchema)
export const eventArraySchema = z.array(eventSchema)
export const categoryArraySchema = z.array(categorySchema)
export const sessionArraySchema = z.array(sessionSchema)
export const classificationArraySchema = z.array(classificationItemSchema)
export const riderArraySchema = z.array(riderSchema)
export const teamArraySchema = z.array(teamSchema)
