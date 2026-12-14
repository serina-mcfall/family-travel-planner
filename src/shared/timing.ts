export type TripGroup = 'upcoming' | 'past'

const DAY_MS = 24 * 60 * 60 * 1000

// "YYYY-MM-DD" as a whole-day number. UTC keeps time zones from shifting it.
// Shared with savings.ts, so both count days the same way.
export function dayNumber(date: string): number {
  const [year, month, day] = date.split('-').map(Number)
  return Date.UTC(year, month - 1, day) / DAY_MS
}

// Where a trip belongs in the list, and its countdown tag.
// `today` is passed in (not read from the clock) so tests stay fixed.
// A trip stays "upcoming" until its last day is over.
export function tripTiming(
  startDate: string,
  endDate: string,
  today: string,
): { group: TripGroup; label: string } {
  const now = dayNumber(today)
  if (dayNumber(endDate) < now) return { group: 'past', label: '' }

  const daysToGo = dayNumber(startDate) - now
  if (daysToGo <= 0) return { group: 'upcoming', label: 'now' }
  if (daysToGo === 1) return { group: 'upcoming', label: 'tomorrow' }
  if (daysToGo < 14) return { group: 'upcoming', label: `in ${daysToGo} days` }
  return { group: 'upcoming', label: `in ${Math.floor(daysToGo / 7)} weeks` }
}

// The device's own date (not UTC), because "today" means today where you are.
export function localToday(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}
