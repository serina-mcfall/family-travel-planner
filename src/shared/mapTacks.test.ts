import { describe, it, expect } from 'vitest'
import { buildMapTacks, type StoredPlace, type StoredTack } from './mapTacks'
import type { Dream, PlaceMatch, Profile, TripSummary } from './types'

const TODAY = '2026-12-17'

const wellington: PlaceMatch = {
  label: 'Wellington, New Zealand',
  lat: -41.29,
  lon: 174.78,
  country: 'New Zealand',
  countryCode: 'NZ',
}
const banff: PlaceMatch = {
  label: 'Banff, Alberta, Canada',
  lat: 51.18,
  lon: -115.57,
  country: 'Canada',
  countryCode: 'CA',
}

const places: StoredPlace[] = [
  { nameKey: 'wellington', ...wellington },
  { nameKey: 'banff', ...banff },
]
const profiles: Profile[] = [
  { id: 'p_a', name: 'Serina', birthYear: 1980 },
  { id: 'p_b', name: 'Gavin', birthYear: 1980 },
]

function trip(id: string, destination: string, startDate: string, endDate: string): TripSummary {
  return { id, destination, startDate, endDate, travellerCount: 2, total: 0, savedAt: '2026-01-01T00:00:00Z' }
}
function dream(id: string, place: string, wentOn: string | null, dreamerIds: string[] = []): Dream {
  return { id, place, why: '', picture: 'city', dreamerIds, createdAt: '2026-01-01T00:00:00Z', wentOn }
}

// Everything empty except what each test adds.
function build(changes: Partial<Parameters<typeof buildMapTacks>[0]>) {
  return buildMapTacks({
    trips: [],
    tripTravellers: {},
    dreams: [],
    tacks: [],
    places,
    profiles,
    today: TODAY,
    ...changes,
  })
}

describe('buildMapTacks', () => {
  it('pins a trip that has ended, with its month and travellers', () => {
    const result = build({
      trips: [trip('t_1', 'Wellington', '2026-12-10', '2026-12-16')],
      tripTravellers: { t_1: ['Serina', 'Nana'] },
    })
    expect(result).toEqual({
      tacks: [
        {
          kind: 'trip',
          id: 't_1',
          name: 'Wellington',
          ...wellington,
          wentMonth: '2026-12',
          names: ['Serina', 'Nana'],
          whoIds: [],
        },
      ],
      unplaced: [],
    })
  })

  it('leaves out a trip ending today or later', () => {
    const result = build({
      trips: [
        trip('t_1', 'Wellington', '2026-12-15', '2026-12-17'),
        trip('t_2', 'Banff', '2027-03-01', '2027-03-05'),
      ],
    })
    expect(result).toEqual({ tacks: [], unplaced: [] })
  })

  it('pins a dream come true, with names from Family', () => {
    const result = build({ dreams: [dream('d_1', 'Banff', '2025-07-04', ['p_b', 'p_a'])] })
    expect(result.tacks).toEqual([
      {
        kind: 'dream',
        id: 'd_1',
        name: 'Banff',
        ...banff,
        wentMonth: '2025-07',
        names: ['Gavin', 'Serina'],
        whoIds: [],
      },
    ])
  })

  it('leaves out a dream that is still a dream', () => {
    expect(build({ dreams: [dream('d_1', 'Banff', null)] })).toEqual({ tacks: [], unplaced: [] })
  })

  it('pins own tacks, dropping names of people no longer in Family', () => {
    const tack: StoredTack = { id: 'k_1', place: banff, wentMonth: null, whoIds: ['p_a', 'p_gone'] }
    expect(build({ tacks: [tack] }).tacks).toEqual([
      {
        kind: 'own',
        id: 'k_1',
        name: banff.label,
        ...banff,
        wentMonth: null,
        names: ['Serina'],
        whoIds: ['p_a', 'p_gone'],
      },
    ])
  })

  it('lists trips and dreams with no known place as not on the map yet', () => {
    const result = build({
      trips: [trip('t_1', "Grandma's", '2026-01-01', '2026-01-03')],
      dreams: [dream('d_1', 'Somewhere secret', '2025-05-05')],
    })
    expect(result).toEqual({
      tacks: [],
      unplaced: [
        { kind: 'trip', id: 't_1', name: "Grandma's" },
        { kind: 'dream', id: 'd_1', name: 'Somewhere secret' },
      ],
    })
  })

  it('finds a place however its name was typed', () => {
    const result = build({ trips: [trip('t_1', '  WELLINGTON ', '2026-01-01', '2026-01-03')] })
    expect(result.tacks.map((tack) => tack.label)).toEqual([wellington.label])
    expect(result.unplaced).toEqual([])
  })
})
