import type { MapTack } from '../../../shared/types'
import { formatMonthYear } from '../../format'

// Trip, dream and tack ids can't clash, but the kind makes each key certain.
export function tackKey(tack: MapTack): string {
  return `${tack.kind}-${tack.id}`
}

// "2025-07" becomes "July 2025"; no month means nothing to say.
export function whenText(wentMonth: string | null): string {
  return wentMonth ? formatMonthYear(`${wentMonth}-01`) : ''
}

// "Banff, Alberta, Canada" → "Banff", for headings and short messages.
export function shortName(name: string): string {
  return name.split(',')[0]
}

// What a tack is called: the name typed for a trip or dream ("Grandma's"),
// or the first part of the place for one added on the map ("Banff").
export function placeName(tack: MapTack): string {
  return tack.kind === 'own' ? shortName(tack.name) : tack.name
}

// What a tack is called out loud: "Banff, July 2025", or just "Banff".
export function tackName(tack: MapTack): string {
  const when = whenText(tack.wentMonth)
  return when ? `${placeName(tack)}, ${when}` : placeName(tack)
}
