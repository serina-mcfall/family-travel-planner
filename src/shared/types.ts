import type { Itinerary } from './itinerary'

export type BudgetLevel = 'budget' | 'mid' | 'splurge'

export interface Profile {
  id: string
  name: string
  birthYear: number
  dietary?: string
  access?: string
  interests?: string
}

export interface TripRequest {
  destination: string
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
  travellerIds: string[]
  budgetLevel: BudgetLevel
  notes?: string
}

// A traveller's name copied into a saved trip, so a past trip still names
// people who were later removed from Family.
export interface TravellerSnapshot {
  id: string
  name: string
}

// The savings planner's amounts for one trip, in whole NZ dollars.
export interface TripSavings {
  travel: number
  accommodation: number
  spending: number
  saved: number
}

// One saved trip, exactly as it was when saved.
export interface SavedTrip {
  id: string
  destination: string
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
  budgetLevel: BudgetLevel
  notes?: string
  travellers: TravellerSnapshot[]
  itinerary: Itinerary
  savedAt: string // ISO timestamp
  savings: TripSavings
}

// What a postcard in the list needs. `total` comes from sumCosts.
export interface TripSummary {
  id: string
  destination: string
  startDate: string
  endDate: string
  travellerCount: number
  total: number
  savedAt: string
}

// The eight paintings a dream can use. `as const` keeps the exact words,
// so `Picture` is the union 'mountains' | 'beach' | ... and nothing else.
export const PICTURES = [
  'mountains',
  'beach',
  'city',
  'forest',
  'castle',
  'wildlife',
  'theme-park',
  'anywhere',
] as const
export type Picture = (typeof PICTURES)[number]

// What someone fills in for a dream place.
export interface DreamInput {
  place: string
  why: string
  picture: Picture
  dreamerIds: string[]
}

// A saved dream. wentOn is null while it's still a dream.
export interface Dream extends DreamInput {
  id: string
  createdAt: string // ISO timestamp
  wentOn: string | null // YYYY-MM-DD
}

// Either the checked value, or one message per field name
export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: Record<string, string> }

// The AI providers someone can plan with. Their names, default models and
// addresses live in providers.ts.
export const PROVIDERS = ['claude', 'openai', 'gemini', 'openrouter'] as const
export type Provider = (typeof PROVIDERS)[number]

// Someone's own AI, kept only in their browser and sent with each plan.
export interface AiChoice {
  provider: Provider
  model: string
  apiKey: string
}
