import { describe, it, expect } from 'vitest'
import {
  validateProfiles,
  validateSavedTrip,
  validateSavings,
  validateTripRequest,
} from './validate'

const knownIds = ['p_a', 'p_b']

// A valid request. Each test changes one thing.
function trip(changes: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    destination: 'Rotorua',
    startDate: '2027-01-04',
    endDate: '2027-01-08',
    travellerIds: ['p_a', 'p_b'],
    budgetLevel: 'mid',
    notes: "we'll have a car",
    ...changes,
  }
}

// Returns the error keys, or [] when the request is valid.
function errorKeys(input: unknown): string[] {
  const result = validateTripRequest(input, knownIds)
  return result.ok ? [] : Object.keys(result.errors)
}

describe('validateTripRequest', () => {
  it('accepts a valid request and returns it', () => {
    const result = validateTripRequest(trip(), knownIds)
    expect(result).toEqual({ ok: true, value: trip() })
  })

  it('accepts a request without notes', () => {
    const { notes, ...withoutNotes } = trip()
    expect(errorKeys(withoutNotes)).toEqual([])
  })

  it('rejects a blank destination', () => {
    expect(errorKeys(trip({ destination: '   ' }))).toEqual(['destination'])
  })

  it('rejects a start date in the wrong format', () => {
    expect(errorKeys(trip({ startDate: '04/01/2027' }))).toEqual(['startDate'])
  })

  it('rejects a start date that does not exist', () => {
    expect(errorKeys(trip({ startDate: '2027-02-30' }))).toEqual(['startDate'])
  })

  it('rejects an end date before the start date', () => {
    const input = trip({ startDate: '2027-01-08', endDate: '2027-01-04' })
    expect(errorKeys(input)).toEqual(['endDate'])
  })

  it('accepts a same-day trip', () => {
    const input = trip({ startDate: '2027-01-04', endDate: '2027-01-04' })
    expect(errorKeys(input)).toEqual([])
  })

  it('accepts a trip of exactly 14 days', () => {
    const input = trip({ startDate: '2027-01-01', endDate: '2027-01-14' })
    expect(errorKeys(input)).toEqual([])
  })

  it('rejects a trip of 15 days', () => {
    const input = trip({ startDate: '2027-01-01', endDate: '2027-01-15' })
    expect(errorKeys(input)).toEqual(['endDate'])
  })

  it('rejects a request with no travellers', () => {
    expect(errorKeys(trip({ travellerIds: [] }))).toEqual(['travellerIds'])
  })

  it('rejects a traveller who does not exist', () => {
    const input = trip({ travellerIds: ['p_a', 'p_zzz'] })
    expect(errorKeys(input)).toEqual(['travellerIds'])
  })

  it('rejects an unknown budget level', () => {
    expect(errorKeys(trip({ budgetLevel: 'luxury' }))).toEqual(['budgetLevel'])
  })

  it('rejects notes that are not text', () => {
    expect(errorKeys(trip({ notes: 42 }))).toEqual(['notes'])
  })

  it('reports every problem at once', () => {
    const input = trip({ destination: '', budgetLevel: 'luxury' })
    expect(errorKeys(input).sort()).toEqual(['budgetLevel', 'destination'])
  })

  it('rejects input that is not an object', () => {
    expect(validateTripRequest(null, knownIds).ok).toBe(false)
    expect(validateTripRequest([], knownIds).ok).toBe(false)
  })
})

describe('validateProfiles', () => {
  const jo = { id: 'p_a', name: 'Grandma Jo', birthYear: 1952, dietary: 'gluten-free' }
  const mia = { id: 'p_b', name: 'Mia', birthYear: 2014 }

  function profileErrors(input: unknown): string[] {
    const result = validateProfiles(input)
    return result.ok ? [] : Object.keys(result.errors)
  }

  it('accepts a valid list and returns it', () => {
    expect(validateProfiles([jo, mia])).toEqual({ ok: true, value: [jo, mia] })
  })

  it('accepts an empty list, so everyone can be deleted', () => {
    expect(validateProfiles([])).toEqual({ ok: true, value: [] })
  })

  it('rejects something that is not a list', () => {
    expect(profileErrors({})).toEqual(['profiles'])
  })

  it('rejects a blank name', () => {
    expect(profileErrors([{ ...mia, name: '  ' }])).toEqual(['profiles'])
  })

  it('rejects a birth year written as text', () => {
    expect(profileErrors([{ ...mia, birthYear: '2014' }])).toEqual(['profiles'])
  })

  it('rejects a birth year in the future', () => {
    expect(profileErrors([{ ...mia, birthYear: 3000 }])).toEqual(['profiles'])
  })

  it('rejects an optional field that is not text', () => {
    expect(profileErrors([{ ...mia, access: 5 }])).toEqual(['profiles'])
  })

  it('rejects two profiles with the same id', () => {
    expect(profileErrors([jo, { ...mia, id: 'p_a' }])).toEqual(['profiles'])
  })
})

describe('validateSavedTrip', () => {
  const profiles = [
    { id: 'p_a', name: 'Grandma Jo', birthYear: 1952 },
    { id: 'p_b', name: 'Mia', birthYear: 2014 },
  ]
  const itinerary = {
    title: 'Napier escape',
    summary: 'Two easy days.',
    days: [
      {
        date: '2027-01-04',
        theme: 'Seaside',
        activities: [
          {
            time: '09:30',
            title: 'Aquarium',
            description: 'Sharks and penguins.',
            familyNotes: 'Flat and indoors.',
            estimatedCost: 50,
          },
        ],
      },
    ],
    tips: ['Book ahead.'],
  }

  // A valid save. Each test changes one part.
  function save(changes: Record<string, unknown> = {}): Record<string, unknown> {
    return { trip: trip(), itinerary, ...changes }
  }

  function saveErrors(input: unknown): string[] {
    const result = validateSavedTrip(input, profiles)
    return result.ok ? [] : Object.keys(result.errors)
  }

  it('accepts a valid save and returns its trip and itinerary', () => {
    const result = validateSavedTrip(save(), profiles)
    expect(result).toEqual({ ok: true, value: { trip: trip(), itinerary } })
  })

  it('rejects a body that is not an object', () => {
    expect(saveErrors(null)).toEqual(['form'])
  })

  it('rejects a missing itinerary', () => {
    expect(saveErrors(save({ itinerary: undefined }))).toEqual(['itinerary'])
  })

  it('rejects an itinerary in the wrong shape', () => {
    const broken = { ...itinerary, days: [{ ...itinerary.days[0], activities: 'lots' }] }
    expect(saveErrors(save({ itinerary: broken }))).toEqual(['itinerary'])
  })

  it('rejects a traveller who is not in the family', () => {
    expect(saveErrors(save({ trip: trip({ travellerIds: ['p_a', 'p_zzz'] }) }))).toEqual([
      'travellerIds',
    ])
  })

  it('rejects an end date before the start date', () => {
    const backwards = trip({ startDate: '2027-01-08', endDate: '2027-01-04' })
    expect(saveErrors(save({ trip: backwards }))).toEqual(['endDate'])
  })
})

describe('validateSavings', () => {
  const valid = { travel: 400, accommodation: 520, spending: 150, saved: 450 }

  function savingsErrors(input: unknown): string[] {
    const result = validateSavings(input)
    return result.ok ? [] : Object.keys(result.errors)
  }

  it('accepts four whole-dollar amounts and returns them', () => {
    expect(validateSavings(valid)).toEqual({ ok: true, value: valid })
  })

  it('counts missing amounts as 0', () => {
    expect(validateSavings({ travel: 100 })).toEqual({
      ok: true,
      value: { travel: 100, accommodation: 0, spending: 0, saved: 0 },
    })
  })

  it('rejects a negative amount', () => {
    expect(savingsErrors({ ...valid, travel: -5 })).toEqual(['travel'])
  })

  it('rejects an amount that is not whole dollars', () => {
    expect(savingsErrors({ ...valid, accommodation: 12.5 })).toEqual(['accommodation'])
  })

  it('rejects an amount written as text', () => {
    expect(savingsErrors({ ...valid, spending: 'lots' })).toEqual(['spending'])
  })

  it('rejects an amount over $1,000,000', () => {
    expect(savingsErrors({ ...valid, saved: 1000001 })).toEqual(['saved'])
  })

  it('rejects a body that is not an object', () => {
    expect(savingsErrors(null)).toEqual(['form'])
  })
})
