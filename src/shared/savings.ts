import { dayNumber } from './timing'

export interface SavingsPlan {
  goal: number
  left: number
  percent: number
  done: boolean
  daysToGo: number
  perWeek: number | null // null with fewer than 7 days to go
  perFortnight: number | null
  perMonth: number | null
}

// How much to save, and how often, before a trip. `today` is passed in
// (not read from the clock) so tests stay fixed.
// Periods round DOWN and amounts round UP, so savers end with a little
// extra rather than coming up short.
export function savingsPlan(input: {
  tripTotal: number
  travel: number
  accommodation: number
  spending: number
  saved: number
  startDate: string
  today: string
}): SavingsPlan {
  const goal = Math.ceil(input.tripTotal + input.travel + input.accommodation + input.spending)
  const left = Math.max(0, goal - input.saved)
  const percent = goal === 0 ? 100 : Math.min(100, Math.floor((input.saved / goal) * 100))
  const daysToGo = Math.max(0, dayNumber(input.startDate) - dayNumber(input.today))

  // Whole periods to go (at least 1), and the amount per period, rounded up.
  const per = (periodDays: number) =>
    Math.ceil(left / Math.max(1, Math.floor(daysToGo / periodDays)))
  const enoughTime = daysToGo >= 7

  return {
    goal,
    left,
    percent,
    done: left === 0,
    daysToGo,
    perWeek: enoughTime ? per(7) : null,
    perFortnight: enoughTime ? per(14) : null,
    perMonth: enoughTime ? per(30) : null,
  }
}
