import type { Itinerary } from '../shared/itinerary'
import { PROVIDER_INFO } from '../shared/providers'
import type { Profile, Provider } from '../shared/types'
import { PLAN_MESSAGES, PlanError } from './ai/errors'
import { STANDING_RULES, buildTripMessage } from './plan'
import { isRecord, validateAiChoice, validateTripRequest } from './validate'

// The connectors, passed in so tests can use pretend ones.
export interface Planners {
  claude: (model: string, apiKey: string, system: string, user: string) => Promise<Itinerary>
  chatStyle: (
    url: string,
    model: string,
    apiKey: string,
    system: string,
    user: string,
  ) => Promise<Itinerary>
  log: (line: string) => void
}

type Result = { status: number; body: unknown }

// POST /api/plan. Three decisions:
// 1. They sent their own AI → plan with it.
// 2. No AI, and they're the owner → plan with the family Claude key.
// 3. No AI, anyone else → ask them to add one. Nothing is spent.
export async function handlePlan(
  body: unknown,
  profiles: Profile[],
  owner: boolean,
  familyKey: string,
  planners: Planners,
): Promise<Result> {
  const tripResult = validateTripRequest(
    body,
    profiles.map((person) => person.id),
  )
  if (!tripResult.ok) return { status: 400, body: { errors: tripResult.errors } }
  const trip = tripResult.value

  const sentAi = isRecord(body) && body.ai !== undefined ? body.ai : undefined
  let provider: Provider
  let model: string
  let apiKey: string

  if (sentAi !== undefined) {
    const aiResult = validateAiChoice(sentAi)
    if (!aiResult.ok) return { status: 400, body: { errors: aiResult.errors } }
    provider = aiResult.value.provider
    model = aiResult.value.model
    apiKey = aiResult.value.apiKey
  } else if (owner) {
    provider = 'claude'
    model = PROVIDER_INFO.claude.defaultModel
    apiKey = familyKey
  } else {
    return { status: 400, body: { errors: { ai: 'Add your AI to start planning.' } } }
  }

  const travellers = profiles.filter((person) => trip.travellerIds.includes(person.id))
  const user = buildTripMessage(trip, travellers)

  try {
    const chatUrl = PROVIDER_INFO[provider].chatUrl
    const itinerary = chatUrl
      ? await planners.chatStyle(chatUrl, model, apiKey, STANDING_RULES, user)
      : await planners.claude(model, apiKey, STANDING_RULES, user)
    return { status: 200, body: { itinerary } }
  } catch (error) {
    // Only our own words reach the log and the page: never the error's text,
    // which might contain a key.
    const category = error instanceof PlanError ? error.category : 'other'
    planners.log(`Plan failed: ${provider} ${category}`)
    return { status: 502, body: { error: PLAN_MESSAGES[category] } }
  }
}
