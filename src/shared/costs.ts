import type { Itinerary } from './itinerary'

export function sumCosts(itinerary: Itinerary): {
  dayTotals: number[]
  tripTotal: number
} {
  const dayTotals = itinerary.days.map((day) =>
    day.activities.reduce((total, activity) => total + activity.estimatedCost, 0),
  )
  const tripTotal = dayTotals.reduce((total, dayTotal) => total + dayTotal, 0)
  return { dayTotals, tripTotal }
}
