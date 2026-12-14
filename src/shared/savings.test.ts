import { describe, it, expect } from 'vitest'
import { savingsPlan } from './savings'

// The spec's example. "today" is fixed, so these never depend on the real date.
const BASE = {
  tripTotal: 605,
  travel: 400,
  accommodation: 520,
  spending: 150,
  saved: 450,
  startDate: '2027-01-04',
  today: '2026-12-05', // 30 days to go
}

describe('savingsPlan', () => {
  it("works out the spec's example with 30 days to go", () => {
    expect(savingsPlan(BASE)).toEqual({
      goal: 1675,
      left: 1225,
      percent: 26,
      done: false,
      daysToGo: 30,
      perWeek: 307,
      perFortnight: 613,
      perMonth: 1225,
    })
  })

  it('rounds the goal up to whole dollars', () => {
    expect(savingsPlan({ ...BASE, tripTotal: 605.2 }).goal).toBe(1676)
  })

  it('never goes below nothing left, and caps the jar at 100%', () => {
    const plan = savingsPlan({ ...BASE, saved: 2000 })
    expect(plan).toMatchObject({ left: 0, percent: 100, done: true })
  })

  it('counts a trip with nothing to pay for as fully saved', () => {
    const plan = savingsPlan({
      ...BASE,
      tripTotal: 0,
      travel: 0,
      accommodation: 0,
      spending: 0,
      saved: 0,
    })
    expect(plan).toMatchObject({ goal: 0, percent: 100, done: true })
  })

  it('uses whole periods with exactly 14 days to go', () => {
    const plan = savingsPlan({ ...BASE, today: '2026-12-21' })
    expect(plan).toMatchObject({ daysToGo: 14, perWeek: 613, perFortnight: 1225, perMonth: 1225 })
  })

  it('needs at least one of each period with exactly 7 days to go', () => {
    const plan = savingsPlan({ ...BASE, today: '2026-12-28' })
    expect(plan).toMatchObject({ daysToGo: 7, perWeek: 1225, perFortnight: 1225, perMonth: 1225 })
  })

  it('gives no per-period amounts with fewer than 7 days to go', () => {
    const plan = savingsPlan({ ...BASE, today: '2026-12-29' })
    expect(plan).toMatchObject({ left: 1225, perWeek: null, perFortnight: null, perMonth: null })
  })

  it('gives no per-period amounts when the trip starts today', () => {
    const plan = savingsPlan({ ...BASE, today: '2027-01-04' })
    expect(plan).toMatchObject({ daysToGo: 0, perWeek: null, perFortnight: null, perMonth: null })
  })
})
