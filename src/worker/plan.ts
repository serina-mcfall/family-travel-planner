import type { Itinerary } from '../shared/itinerary'
import { PROVIDER_INFO } from '../shared/providers'
import type { Profile, TripRequest } from '../shared/types'
import { ageInTripYear } from './ages'
import { planWithClaude } from './ai/claude'

// The same every time. Copied from the spec's standing rules.
export const STANDING_RULES = `You plan family holidays in New Zealand dollars. Write a realistic day-by-day itinerary for the travellers described.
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

// Plans with the family Claude key and the default model. The plan route
// switches to the connectors in ai/ in Task 4 of the bring-your-own-AI plan.
export async function generateItinerary(
  apiKey: string,
  trip: TripRequest,
  travellers: Profile[],
): Promise<Itinerary> {
  return planWithClaude(
    PROVIDER_INFO.claude.defaultModel,
    apiKey,
    STANDING_RULES,
    buildTripMessage(trip, travellers),
  )
}
