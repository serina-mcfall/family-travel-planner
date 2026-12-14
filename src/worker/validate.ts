import { ItinerarySchema, type Itinerary } from '../shared/itinerary'
import type { BudgetLevel, Profile, TripRequest, ValidationResult } from '../shared/types'

const MAX_TRIP_DAYS = 14
const DAY_MS = 24 * 60 * 60 * 1000
const BUDGET_LEVELS: BudgetLevel[] = ['budget', 'mid', 'splurge']

// True for a plain object like { a: 1 }, false for null, arrays, strings...
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// Turns "YYYY-MM-DD" into a UTC timestamp, or null if it isn't a real date.
// UTC keeps New Zealand time zones from shifting the day.
function parseDate(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null
  }
  const [year, month, day] = value.split('-').map(Number)
  const time = Date.UTC(year, month - 1, day)
  const date = new Date(time)
  // 2027-02-30 rolls over to March, so the parts no longer match.
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null
  }
  return time
}

export function validateTripRequest(
  input: unknown,
  knownIds: string[],
): ValidationResult<TripRequest> {
  if (!isRecord(input)) {
    return { ok: false, errors: { form: 'The trip details were missing.' } }
  }

  const errors: Record<string, string> = {}
  const { destination, startDate, endDate, travellerIds, budgetLevel, notes } = input

  if (typeof destination !== 'string' || destination.trim() === '') {
    errors.destination = 'Please enter a destination.'
  }

  const start = parseDate(startDate)
  const end = parseDate(endDate)
  if (start === null) {
    errors.startDate = 'Please choose a valid start date.'
  }
  if (end === null) {
    errors.endDate = 'Please choose a valid end date.'
  } else if (start !== null) {
    const tripDays = (end - start) / DAY_MS + 1 // both days count
    if (end < start) {
      errors.endDate = "The end date can't be before the start date."
    } else if (tripDays > MAX_TRIP_DAYS) {
      errors.endDate = `Trips can be at most ${MAX_TRIP_DAYS} days.`
    }
  }

  if (
    !Array.isArray(travellerIds) ||
    travellerIds.length === 0 ||
    !travellerIds.every((id) => typeof id === 'string')
  ) {
    errors.travellerIds = 'Please choose at least one traveller.'
  } else if (!travellerIds.every((id) => knownIds.includes(id))) {
    errors.travellerIds = 'One of the chosen travellers no longer exists.'
  }

  if (!BUDGET_LEVELS.includes(budgetLevel as BudgetLevel)) {
    errors.budgetLevel = 'Please choose a budget level.'
  }

  if (notes !== undefined && typeof notes !== 'string') {
    errors.notes = 'Notes must be text.'
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors }
  }

  // Build a clean object so unexpected extra fields are dropped.
  const value: TripRequest = {
    destination: destination as string,
    startDate: startDate as string,
    endDate: endDate as string,
    travellerIds: travellerIds as string[],
    budgetLevel: budgetLevel as BudgetLevel,
  }
  if (notes !== undefined) {
    value.notes = notes as string
  }
  return { ok: true, value }
}

const OPTIONAL_TEXT_FIELDS = ['dietary', 'access', 'interests'] as const

// PUT replaces the whole family list, so a bad request must never get through:
// it would wipe everyone's details.
export function validateProfiles(input: unknown): ValidationResult<Profile[]> {
  const fail = (message: string): ValidationResult<Profile[]> => ({
    ok: false,
    errors: { profiles: message },
  })

  if (!Array.isArray(input)) {
    return fail('The family list was missing.')
  }

  const thisYear = new Date().getUTCFullYear()
  const seenIds = new Set<string>()
  const profiles: Profile[] = []

  for (const [index, item] of input.entries()) {
    const position = `Person ${index + 1}`
    if (!isRecord(item)) {
      return fail(`${position} is missing their details.`)
    }
    const { id, name, birthYear } = item

    if (typeof id !== 'string' || id === '') {
      return fail(`${position} is missing an id.`)
    }
    if (seenIds.has(id)) {
      return fail(`${position} has the same id as someone else.`)
    }
    seenIds.add(id)

    if (typeof name !== 'string' || name.trim() === '') {
      return fail(`${position} needs a name.`)
    }
    if (
      typeof birthYear !== 'number' ||
      !Number.isInteger(birthYear) ||
      birthYear < 1900 ||
      birthYear > thisYear
    ) {
      return fail(`${name} needs a birth year between 1900 and ${thisYear}.`)
    }

    // Build a clean profile so unexpected extra fields are dropped.
    const profile: Profile = { id, name, birthYear }
    for (const field of OPTIONAL_TEXT_FIELDS) {
      const value = item[field]
      if (value === undefined) continue
      if (typeof value !== 'string') {
        return fail(`${name}'s ${field} must be text.`)
      }
      profile[field] = value
    }
    profiles.push(profile)
  }

  return { ok: true, value: profiles }
}

// Checks a "save this trip" request. The page sends back a plan Claude
// already shaped, but anything arriving from a browser is checked again:
// the trip by the same rules as planning, the itinerary by the same schema.
export function validateSavedTrip(
  input: unknown,
  profiles: Profile[],
): ValidationResult<{ trip: TripRequest; itinerary: Itinerary }> {
  if (!isRecord(input)) {
    return { ok: false, errors: { form: 'The trip to save was missing.' } }
  }

  const errors: Record<string, string> = {}

  const trip = validateTripRequest(
    input.trip,
    profiles.map((person) => person.id),
  )
  if (!trip.ok) Object.assign(errors, trip.errors)

  const itinerary = ItinerarySchema.safeParse(input.itinerary)
  if (!itinerary.success) {
    errors.itinerary = "This plan couldn't be read, so it wasn't saved."
  }

  if (!trip.ok || !itinerary.success) return { ok: false, errors }
  return { ok: true, value: { trip: trip.value, itinerary: itinerary.data } }
}
