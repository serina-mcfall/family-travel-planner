import { describe, it, expect } from 'vitest'
import {
  validateAiChoice,
  validateDream,
  validatePlaceFix,
  validateProfiles,
  validateSavedTrip,
  validateSavings,
  validateSearch,
  validateTack,
  validateTripRequest,
  validateWentOn,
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

describe('validateDream', () => {
  const good = {
    place: 'Queenstown',
    why: 'See real snow',
    picture: 'mountains',
    dreamerIds: ['p_a', 'p_b'],
  }

  it('accepts a full dream', () => {
    expect(validateDream(good)).toEqual({ ok: true, value: good })
  })

  it('trims the place and why', () => {
    const result = validateDream({ ...good, place: '  Queenstown ', why: ' See real snow  ' })
    expect(result).toEqual({ ok: true, value: good })
  })

  it('treats a missing why and dreamers as empty', () => {
    expect(validateDream({ place: 'Rome', picture: 'city' })).toEqual({
      ok: true,
      value: { place: 'Rome', why: '', picture: 'city', dreamerIds: [] },
    })
  })

  it('removes duplicate dreamers', () => {
    const result = validateDream({ ...good, dreamerIds: ['p_a', 'p_a', 'p_b'] })
    expect(result.ok && result.value.dreamerIds).toEqual(['p_a', 'p_b'])
  })

  it('needs a place', () => {
    expect(validateDream({ ...good, place: '   ' })).toEqual({
      ok: false,
      errors: { place: 'Please enter a place, like Queenstown.' },
    })
  })

  it('allows 80 characters of place but not 81', () => {
    expect(validateDream({ ...good, place: 'a'.repeat(80) }).ok).toBe(true)
    expect(validateDream({ ...good, place: 'a'.repeat(81) })).toEqual({
      ok: false,
      errors: { place: 'Please keep the place to 80 characters or fewer.' },
    })
  })

  it('allows 200 characters of why but not 201', () => {
    expect(validateDream({ ...good, why: 'a'.repeat(200) }).ok).toBe(true)
    expect(validateDream({ ...good, why: 'a'.repeat(201) })).toEqual({
      ok: false,
      errors: { why: 'Please keep this to 200 characters or fewer.' },
    })
  })

  it('needs one of the eight pictures', () => {
    for (const picture of ['volcano', '', undefined, 3]) {
      expect(validateDream({ ...good, picture })).toEqual({
        ok: false,
        errors: { picture: 'Please choose a picture.' },
      })
    }
  })

  it('rejects dreamers that are not a short list of ids', () => {
    const bad = [
      'p_a',
      ['p_a', 7],
      ['p_a', ''],
      ['x'.repeat(41)],
      Array.from({ length: 21 }, (_, i) => `p_${i}`),
    ]
    for (const dreamerIds of bad) {
      expect(validateDream({ ...good, dreamerIds })).toEqual({
        ok: false,
        errors: { dreamerIds: 'Please choose people from your Family list.' },
      })
    }
  })

  it('allows 20 dreamers with 40-character ids', () => {
    const dreamerIds = Array.from({ length: 20 }, (_, i) => `${i}`.padStart(40, 'p'))
    expect(validateDream({ ...good, dreamerIds }).ok).toBe(true)
  })

  it('reports every problem at once', () => {
    const result = validateDream({ place: '', picture: 'nope', dreamerIds: 'p_a' })
    expect(result.ok === false && Object.keys(result.errors).sort()).toEqual([
      'dreamerIds',
      'picture',
      'place',
    ])
  })

  it('rejects a body that is not an object', () => {
    for (const input of [null, 'Queenstown', [good]]) {
      expect(validateDream(input)).toEqual({
        ok: false,
        errors: { form: 'The dream was missing.' },
      })
    }
  })
})

describe('validateWentOn', () => {
  const message = 'Please send a real date, like 2026-12-15.'

  it('accepts a real date', () => {
    expect(validateWentOn({ wentOn: '2026-12-15' })).toEqual({ ok: true, value: '2026-12-15' })
  })

  it('accepts null, which moves a dream back', () => {
    expect(validateWentOn({ wentOn: null })).toEqual({ ok: true, value: null })
  })

  it('rejects impossible dates and wrong shapes', () => {
    for (const wentOn of ['2026-02-30', '15/12/2026', '2026-12-5', '', 20261215]) {
      expect(validateWentOn({ wentOn })).toEqual({ ok: false, errors: { wentOn: message } })
    }
  })

  it('rejects a missing date or a body that is not an object', () => {
    for (const input of [{}, null, 'x']) {
      expect(validateWentOn(input)).toEqual({ ok: false, errors: { wentOn: message } })
    }
  })
})

describe('validateAiChoice', () => {
  const KEY = 'sk-test-0123456789abcdef'
  const good = { provider: 'openai', model: 'gpt-6.3-astra', apiKey: KEY }

  it('accepts each provider', () => {
    for (const provider of ['claude', 'openai', 'gemini', 'openrouter']) {
      expect(validateAiChoice({ ...good, provider }).ok).toBe(true)
    }
  })

  it('trims the model', () => {
    const result = validateAiChoice({ ...good, model: '  gpt-6.3-astra ' })
    expect(result.ok && result.value.model).toBe('gpt-6.3-astra')
  })

  it('needs a known provider', () => {
    expect(validateAiChoice({ ...good, provider: 'skynet' })).toEqual({
      ok: false,
      errors: { provider: 'Please choose an AI provider.' },
    })
  })

  it('allows a model of 1 to 100 characters', () => {
    expect(validateAiChoice({ ...good, model: 'a' }).ok).toBe(true)
    expect(validateAiChoice({ ...good, model: 'a'.repeat(100) }).ok).toBe(true)
    for (const model of ['', '   ', 'a'.repeat(101), 7]) {
      expect(validateAiChoice({ ...good, model })).toEqual({
        ok: false,
        errors: { model: 'Please enter a model name.' },
      })
    }
  })

  it('allows a key of 10 to 300 characters with no spaces', () => {
    expect(validateAiChoice({ ...good, apiKey: 'k'.repeat(10) }).ok).toBe(true)
    expect(validateAiChoice({ ...good, apiKey: 'k'.repeat(300) }).ok).toBe(true)
    const bad = ['k'.repeat(9), 'k'.repeat(301), 'sk-test 0123456789', `${KEY}\n`, 12345678901]
    for (const apiKey of bad) {
      expect(validateAiChoice({ ...good, apiKey })).toEqual({
        ok: false,
        errors: { apiKey: "That doesn't look like an API key. Please paste it again." },
      })
    }
  })

  it('rejects a choice that is not an object', () => {
    for (const input of [null, 'openai', [good]]) {
      expect(validateAiChoice(input)).toEqual({
        ok: false,
        errors: { ai: 'Add your AI to start planning.' },
      })
    }
  })

  it('never repeats the key in an error', () => {
    const result = validateAiChoice({ provider: 'nope', model: '', apiKey: `${KEY} oops` })
    expect(JSON.stringify(result)).not.toContain(KEY)
  })
})

// ---------- Our map ----------

const place = { label: 'Banff, Alberta, Canada', lat: 51.18, lon: -115.57, country: 'Canada', countryCode: 'CA' }
const TODAY = '2026-12-17'

describe('validateSearch', () => {
  it('trims and accepts 2 to 80 characters', () => {
    expect(validateSearch('  Banff ')).toEqual({ ok: true, value: 'Banff' })
    expect(validateSearch('ab').ok).toBe(true)
    expect(validateSearch('a'.repeat(80)).ok).toBe(true)
  })
  it('rejects anything shorter, longer or not text', () => {
    for (const q of ['a', ' ', 'a'.repeat(81), undefined, 7]) {
      expect(validateSearch(q)).toEqual({ ok: false, errors: { q: 'Please type at least two letters of the place.' } })
    }
  })
})

describe('validateTack', () => {
  const good = { place, wentMonth: '2019-07', whoIds: ['p_a', 'p_b'] }
  it('accepts a full tack', () => {
    expect(validateTack(good, TODAY)).toEqual({ ok: true, value: good })
  })
  it('treats a missing month and people as none', () => {
    expect(validateTack({ place }, TODAY)).toEqual({ ok: true, value: { place, wentMonth: null, whoIds: [] } })
  })
  it('removes duplicate people', () => {
    const r = validateTack({ ...good, whoIds: ['p_a', 'p_a'] }, TODAY)
    expect(r.ok && r.value.whoIds).toEqual(['p_a'])
  })
  it('needs a place from the list', () => {
    const bad = [undefined, {}, { ...place, label: '' }, { ...place, label: 'x'.repeat(121) },
      { ...place, lat: 91 }, { ...place, lat: -91 }, { ...place, lon: 181 }, { ...place, lat: '51' },
      { ...place, countryCode: 'CAN' }]
    for (const p of bad) {
      expect(validateTack({ ...good, place: p }, TODAY)).toEqual({ ok: false, errors: { place: 'Please choose a place from the list.' } })
    }
  })
  it('allows an empty country code and the edges of the map', () => {
    expect(validateTack({ ...good, place: { ...place, countryCode: '' } }, TODAY).ok).toBe(true)
    expect(validateTack({ ...good, place: { ...place, lat: -90, lon: 180 } }, TODAY).ok).toBe(true)
  })
  it('needs a real month that has happened', () => {
    expect(validateTack({ ...good, wentMonth: '2026-12' }, TODAY).ok).toBe(true)
    expect(validateTack({ ...good, wentMonth: '1900-01' }, TODAY).ok).toBe(true)
    for (const m of ['2027-01', '1899-12', '2019-13', '2019-7', 'July 2019', 201907]) {
      expect(validateTack({ ...good, wentMonth: m }, TODAY)).toEqual({ ok: false, errors: { wentMonth: 'Please choose a month and year that have happened.' } })
    }
  })
  it('rejects people that are not a short list of ids', () => {
    for (const whoIds of ['p_a', [7], [''], ['x'.repeat(41)], Array.from({ length: 21 }, (_, i) => `p_${i}`)]) {
      expect(validateTack({ ...good, whoIds }, TODAY)).toEqual({ ok: false, errors: { whoIds: 'Please choose people from your Family list.' } })
    }
  })
  it('rejects a body that is not an object', () => {
    expect(validateTack(null, TODAY)).toEqual({ ok: false, errors: { form: 'The tack was missing.' } })
  })
})

describe('validatePlaceFix', () => {
  it('accepts a name and a place', () => {
    expect(validatePlaceFix({ name: ' Wellington ', place })).toEqual({ ok: true, value: { name: 'Wellington', place } })
  })
  it('needs a name of 1 to 80 characters and a place', () => {
    expect(validatePlaceFix({ name: '', place })).toEqual({ ok: false, errors: { name: 'Please give the place name to fix.' } })
    expect(validatePlaceFix({ name: 'x'.repeat(81), place }).ok).toBe(false)
    expect(validatePlaceFix({ name: 'Wellington', place: {} })).toEqual({ ok: false, errors: { place: 'Please choose a place from the list.' } })
  })
})
