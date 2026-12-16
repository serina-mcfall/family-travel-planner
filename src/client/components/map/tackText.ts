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

// What a tack is called out loud: "Banff, July 2025", or just "Banff".
export function tackName(tack: MapTack): string {
  const when = whenText(tack.wentMonth)
  return when ? `${tack.name}, ${when}` : tack.name
}
