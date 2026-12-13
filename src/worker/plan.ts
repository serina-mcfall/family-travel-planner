import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { ItinerarySchema, type Itinerary } from '../shared/itinerary'
import type { Profile, TripRequest } from '../shared/types'
import { ageInTripYear } from './ages'

const MODEL = 'claude-opus-5-5'

// The same every time. Copied from the spec's standing rules.
const STANDING_RULES = `You plan family holidays in New Zealand dollars. Write a realistic day-by-day itinerary for the travellers described.
Every estimatedCost is the total for the whole group, never per person. Use 0 for free activities.
Respect every dietary and access note for every traveller, and say in familyNotes how each activity suits them.
Pace each day for the youngest and the oldest traveller. Leave time for meals and rest.
Match the budget level: "budget" favours free and low-cost options, "mid" is a typical family holiday, "splurge" allows special experiences.`

// Turns the trip into plain text. Empty fields are left out.
export function buildTripMessage(trip: TripRequest, travellers: Profile[]): string {
  const lines = [
    `Destination: ${trip.destination}`,
    `Dates: ${trip.startDate} to ${trip.endDate}`,
    `Budget level: ${trip.budgetLevel}`,
  ]
  if (trip.notes?.trim()) {
    lines.push(`Notes: ${trip.notes.trim()}`)
  }

  lines.push('', 'Travellers:')
  for (const person of travellers) {
    const parts = [`${person.name}, about ${ageInTripYear(person.birthYear, trip.startDate)}.`]
    if (person.dietary?.trim()) parts.push(`Dietary: ${person.dietary.trim()}.`)
    if (person.access?.trim()) parts.push(`Access: ${person.access.trim()}.`)
    if (person.interests?.trim()) parts.push(`Interests: ${person.interests.trim()}.`)
    lines.push(`- ${parts.join(' ')}`)
  }

  return lines.join('\n')
}

// Asks Claude for an itinerary. Throws if anything goes wrong.
export async function generateItinerary(
  apiKey: string,
  trip: TripRequest,
  travellers: Profile[],
): Promise<Itinerary> {
  const client = new Anthropic({ apiKey })
  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    system: STANDING_RULES,
    messages: [{ role: 'user', content: buildTripMessage(trip, travellers) }],
    output_config: { format: zodOutputFormat(ItinerarySchema) },
  })

  if (response.stop_reason === 'refusal') {
    throw new Error('Claude declined to write this plan')
  }
  if (response.stop_reason === 'max_tokens') {
    throw new Error('The plan was cut off before it finished')
  }
  if (response.parsed_output === null) {
    throw new Error("The plan didn't match the itinerary shape")
  }
  return response.parsed_output
}
