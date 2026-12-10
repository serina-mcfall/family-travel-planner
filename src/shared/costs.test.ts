import { describe, it, expect } from 'vitest'
import { sumCosts } from './costs'
import type { Activity, Day, Itinerary } from './itinerary'

// Small builders so each test only states what matters: the costs.
function activity(estimatedCost: number): Activity {
  return {
    time: '09:00',
    title: 'Activity',
    description: '',
    familyNotes: '',
    estimatedCost,
  }
}

function day(costs: number[]): Day {
  return { date: '2027-01-04', theme: '', activities: costs.map(activity) }
}

function itinerary(days: Day[]): Itinerary {
  return { title: '', summary: '', days, tips: [] }
}

describe('sumCosts', () => {
  it('adds up each day and the whole trip', () => {
    const result = sumCosts(itinerary([day([20, 30]), day([0, 15])]))
    expect(result).toEqual({ dayTotals: [50, 15], tripTotal: 65 })
  })

  it('counts a day with no activities as 0', () => {
    const result = sumCosts(itinerary([day([10]), day([])]))
    expect(result).toEqual({ dayTotals: [10, 0], tripTotal: 10 })
  })

  it('returns zero totals when there are no days', () => {
    const result = sumCosts(itinerary([]))
    expect(result).toEqual({ dayTotals: [], tripTotal: 0 })
  })
})
