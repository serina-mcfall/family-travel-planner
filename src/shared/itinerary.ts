import { z } from 'zod'

// The shape Claude must fill in. Totals are left out on purpose:
// the page adds them up from estimatedCost.
const ActivitySchema = z.object({
  time: z.string().describe('24-hour time, HH:MM'),
  title: z.string(),
  description: z.string(),
  familyNotes: z
    .string()
    .describe('How this activity suits these particular travellers'),
  estimatedCost: z
    .number()
    .describe('NZD, total for the whole group, not per person. 0 if free.'),
})

const DaySchema = z.object({
  date: z.string().describe('YYYY-MM-DD'),
  theme: z.string(),
  activities: z.array(ActivitySchema),
})

export const ItinerarySchema = z.object({
  title: z.string(),
  summary: z.string().describe('2–3 sentences'),
  days: z.array(DaySchema),
  tips: z.array(z.string()),
})

export type Itinerary = z.infer<typeof ItinerarySchema>
export type Day = Itinerary['days'][number]
export type Activity = Day['activities'][number]
