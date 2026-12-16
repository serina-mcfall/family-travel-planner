import { nameKey } from './places'
import { tripTiming } from './timing'
import type { Dream, MapTack, PlaceMatch, Profile, TripSummary, UnplacedName } from './types'

// A row from the places table: where a typed name is on the map.
export interface StoredPlace extends PlaceMatch {
  nameKey: string
}

// A row from the tacks table: a place added by hand.
export interface StoredTack {
  id: string
  place: PlaceMatch
  wentMonth: string | null
  whoIds: string[]
}

// Gathers every tack for the map: past trips, dreams come true and own tacks.
// Trips and dreams whose place isn't known yet go to `unplaced` instead.
export function buildMapTacks(input: {
  trips: TripSummary[]
  tripTravellers: Record<string, string[]> // trip id → traveller names
  dreams: Dream[]
  tacks: StoredTack[]
  places: StoredPlace[]
  profiles: Profile[]
  today: string // YYYY-MM-DD
}): { tacks: MapTack[]; unplaced: UnplacedName[] } {
  const { trips, tripTravellers, dreams, tacks, places, profiles, today } = input
  const placeByKey = new Map(places.map((row) => [row.nameKey, row]))
  const nameById = new Map(profiles.map((person) => [person.id, person.name]))
  // People removed from Family have no name, so they drop off.
  const namesOf = (ids: string[]) => ids.flatMap((id) => nameById.get(id) ?? [])

  const result: { tacks: MapTack[]; unplaced: UnplacedName[] } = { tacks: [], unplaced: [] }

  function add(
    kind: 'trip' | 'dream',
    id: string,
    name: string,
    wentMonth: string,
    names: string[],
  ) {
    const found = placeByKey.get(nameKey(name))
    if (!found) {
      result.unplaced.push({ kind, id, name })
      return
    }
    const { label, lat, lon, country, countryCode } = found
    result.tacks.push({ kind, id, name, label, lat, lon, country, countryCode, wentMonth, names, whoIds: [] })
  }

  // The same rule as Memories: a trip counts once its last day is over.
  for (const trip of trips) {
    if (tripTiming(trip.startDate, trip.endDate, today).group === 'past') {
      add('trip', trip.id, trip.destination, trip.startDate.slice(0, 7), tripTravellers[trip.id] ?? [])
    }
  }
  for (const dream of dreams) {
    if (dream.wentOn) {
      add('dream', dream.id, dream.place, dream.wentOn.slice(0, 7), namesOf(dream.dreamerIds))
    }
  }
  for (const tack of tacks) {
    result.tacks.push({
      kind: 'own',
      id: tack.id,
      name: tack.place.label,
      ...tack.place,
      wentMonth: tack.wentMonth,
      names: namesOf(tack.whoIds),
      whoIds: tack.whoIds,
    })
  }
  return result
}
