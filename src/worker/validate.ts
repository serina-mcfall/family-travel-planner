import { ItinerarySchema, type Itinerary } from '../shared/itinerary'
import {
  PICTURES,
  PROVIDERS,
  type AiChoice,
  type BudgetLevel,
  type DreamInput,
  type PlaceMatch,
  type Profile,
  type TackInput,
  type TripRequest,
  type TripSavings,
  type ValidationResult,
} from '../shared/types'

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

const MAX_AMOUNT = 1_000_000
const SAVINGS_FIELDS = ['travel', 'accommodation', 'spending', 'saved'] as const

// Checks the savings planner's four amounts: whole NZ dollars from 0 to
// $1,000,000. A missing amount counts as 0. Errors are keyed by field, so
// each appears beside its own box.
export function validateSavings(input: unknown): ValidationResult<TripSavings> {
  if (!isRecord(input)) {
    return { ok: false, errors: { form: 'The savings amounts were missing.' } }
  }

  const errors: Record<string, string> = {}
  const value: TripSavings = { travel: 0, accommodation: 0, spending: 0, saved: 0 }

  for (const field of SAVINGS_FIELDS) {
    const amount = input[field]
    if (amount === undefined) continue
    if (
      typeof amount !== 'number' ||
      !Number.isInteger(amount) ||
      amount < 0 ||
      amount > MAX_AMOUNT
    ) {
      errors[field] = 'Please enter a whole number of dollars, like 250.'
    } else {
      value[field] = amount
    }
  }

  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, value }
}

// ---------- Dream places ----------

const MAX_PLACE = 80
const MAX_WHY = 200
const MAX_DREAMERS = 20
const MAX_ID = 40
const WENT_ON_MESSAGE = 'Please send a real date, like 2026-12-15.'

// Checks a dream from the page. Every problem is reported at once,
// keyed by field, so each message can sit beside its box.
export function validateDream(input: unknown): ValidationResult<DreamInput> {
  if (!isRecord(input)) return { ok: false, errors: { form: 'The dream was missing.' } }
  const errors: Record<string, string> = {}

  const place = typeof input.place === 'string' ? input.place.trim() : ''
  if (place === '') errors.place = 'Please enter a place, like Queenstown.'
  else if (place.length > MAX_PLACE) errors.place = 'Please keep the place to 80 characters or fewer.'

  // Missing means "no reason given"; anything that isn't text is a problem.
  const why = input.why === undefined ? '' : typeof input.why === 'string' ? input.why.trim() : null
  if (why === null || why.length > MAX_WHY) {
    errors.why = 'Please keep this to 200 characters or fewer.'
  }

  const picture = PICTURES.find((name) => name === input.picture)
  if (!picture) errors.picture = 'Please choose a picture.'

  const ids: unknown = input.dreamerIds === undefined ? [] : input.dreamerIds
  const idsOk =
    Array.isArray(ids) &&
    ids.length <= MAX_DREAMERS &&
    ids.every((id) => typeof id === 'string' && id.length >= 1 && id.length <= MAX_ID)
  if (!idsOk) errors.dreamerIds = 'Please choose people from your Family list.'

  // The extra checks also tell TypeScript the values are now safe to use.
  if (Object.keys(errors).length > 0 || !picture || why === null || !idsOk) {
    return { ok: false, errors }
  }
  // A Set keeps the first of each id, in order.
  return { ok: true, value: { place, why, picture, dreamerIds: [...new Set(ids as string[])] } }
}

// Checks the "We went!" date: a real YYYY-MM-DD, or null to move a dream back.
export function validateWentOn(input: unknown): ValidationResult<string | null> {
  if (!isRecord(input) || !('wentOn' in input)) {
    return { ok: false, errors: { wentOn: WENT_ON_MESSAGE } }
  }
  if (input.wentOn === null) return { ok: true, value: null }
  return parseDate(input.wentOn) === null
    ? { ok: false, errors: { wentOn: WENT_ON_MESSAGE } }
    : { ok: true, value: input.wentOn as string }
}

// ---------- Bring your own AI ----------

const MAX_MODEL = 100
const MIN_KEY = 10
const MAX_KEY = 300

// Checks the AI choice sent with a plan. Errors never repeat the key.
export function validateAiChoice(input: unknown): ValidationResult<AiChoice> {
  if (!isRecord(input)) return { ok: false, errors: { ai: 'Add your AI to start planning.' } }
  const errors: Record<string, string> = {}

  const provider = PROVIDERS.find((name) => name === input.provider)
  if (!provider) errors.provider = 'Please choose an AI provider.'

  const model = typeof input.model === 'string' ? input.model.trim() : ''
  if (model.length < 1 || model.length > MAX_MODEL) errors.model = 'Please enter a model name.'

  // Keys never contain spaces or line breaks, so any whitespace means a bad paste.
  const apiKey = input.apiKey
  const keyOk =
    typeof apiKey === 'string' &&
    apiKey.length >= MIN_KEY &&
    apiKey.length <= MAX_KEY &&
    !/\s/.test(apiKey)
  if (!keyOk) errors.apiKey = "That doesn't look like an API key. Please paste it again."

  if (Object.keys(errors).length > 0 || !provider || !keyOk) return { ok: false, errors }
  return { ok: true, value: { provider, model, apiKey: apiKey as string } }
}

// ---------- Our map ----------

const MAX_SEARCH = 80
const MAX_LABEL = 120
const MAX_WHO = 20
const PLACE_MESSAGE = 'Please choose a place from the list.'
const MONTH_MESSAGE = 'Please choose a month and year that have happened.'
const WHO_MESSAGE = 'Please choose people from your Family list.'

// What someone typed into "Where did you go?".
export function validateSearch(q: unknown): ValidationResult<string> {
  const text = typeof q === 'string' ? q.trim() : ''
  if (text.length < 2 || text.length > MAX_SEARCH) {
    return { ok: false, errors: { q: 'Please type at least two letters of the place.' } }
  }
  return { ok: true, value: text }
}

// A place picked from the search list. Returns a clean copy, or null.
function checkPlace(input: unknown): PlaceMatch | null {
  if (!isRecord(input)) return null
  const { lat, lon, country, countryCode } = input
  const label = typeof input.label === 'string' ? input.label.trim() : ''
  const inRange = (n: unknown, limit: number) =>
    typeof n === 'number' && Number.isFinite(n) && n >= -limit && n <= limit
  if (
    label.length < 1 ||
    label.length > MAX_LABEL ||
    !inRange(lat, 90) ||
    !inRange(lon, 180) ||
    typeof country !== 'string' ||
    country.length > MAX_LABEL ||
    typeof countryCode !== 'string' ||
    !/^([A-Z]{2})?$/.test(countryCode)
  ) {
    return null
  }
  return { label, lat: lat as number, lon: lon as number, country, countryCode }
}

// A tack added or edited by hand. Every problem is reported at once.
export function validateTack(input: unknown, today: string): ValidationResult<TackInput> {
  if (!isRecord(input)) return { ok: false, errors: { form: 'The tack was missing.' } }
  const errors: Record<string, string> = {}

  const place = checkPlace(input.place)
  if (!place) errors.place = PLACE_MESSAGE

  // Missing means "we don't remember when". A real month from 1900 to this month.
  const month = input.wentMonth ?? null
  const monthOk =
    month === null ||
    (typeof month === 'string' &&
      /^\d{4}-\d{2}$/.test(month) &&
      parseDate(`${month}-01`) !== null &&
      month >= '1900-01' &&
      month <= today.slice(0, 7))
  if (!monthOk) errors.wentMonth = MONTH_MESSAGE

  const ids: unknown = input.whoIds === undefined ? [] : input.whoIds
  const idsOk =
    Array.isArray(ids) &&
    ids.length <= MAX_WHO &&
    ids.every((id) => typeof id === 'string' && id.length >= 1 && id.length <= MAX_ID)
  if (!idsOk) errors.whoIds = WHO_MESSAGE

  if (Object.keys(errors).length > 0 || !place) return { ok: false, errors }
  // A Set keeps the first of each id, in order.
  return {
    ok: true,
    value: { place, wentMonth: month as string | null, whoIds: [...new Set(ids as string[])] },
  }
}

// "Wrong spot?": the name as typed on a trip or dream, and the place it really is.
export function validatePlaceFix(
  input: unknown,
): ValidationResult<{ name: string; place: PlaceMatch }> {
  if (!isRecord(input)) return { ok: false, errors: { form: 'The place was missing.' } }
  const errors: Record<string, string> = {}

  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (name.length < 1 || name.length > MAX_PLACE) errors.name = 'Please give the place name to fix.'

  const place = checkPlace(input.place)
  if (!place) errors.place = PLACE_MESSAGE

  if (Object.keys(errors).length > 0 || !place) return { ok: false, errors }
  return { ok: true, value: { name, place } }
}
