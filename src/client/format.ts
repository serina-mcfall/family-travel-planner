// Formatters are made once ("configure once, reuse") and used many times.
const money = new Intl.NumberFormat('en-NZ', { style: 'currency', currency: 'NZD' })

// Whole dollars for the savings planner: "$1,675", and "$0" stays "$0".
const dollars = new Intl.NumberFormat('en-NZ', {
  style: 'currency',
  currency: 'NZD',
  maximumFractionDigits: 0,
})

const longDate = new Intl.DateTimeFormat('en-NZ', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC', // the date has no time zone, so read and show it as UTC
})

// "Free" in words, so a free activity never relies on colour or "$0.00".
export function formatMoney(amount: number): string {
  return amount === 0 ? 'Free' : money.format(amount)
}

export function formatDollars(amount: number): string {
  return dollars.format(amount)
}

const monthYear = new Intl.DateTimeFormat('en-NZ', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

// "2026-12-15" becomes "December 2026", for the "We went!" stamp.
export function formatMonthYear(date: string): string {
  const time = Date.parse(`${date}T00:00:00Z`)
  return Number.isNaN(time) ? date : monthYear.format(time)
}

// "2027-01-04" becomes "Monday, 4 January". Unreadable input is shown as-is.
export function formatDate(date: string): string {
  const time = Date.parse(`${date}T00:00:00Z`)
  return Number.isNaN(time) ? date : longDate.format(time)
}

// A one-day trip shows its date once, not "Monday, 4 January to Monday, 4 January".
export function formatDateRange(startDate: string, endDate: string): string {
  return startDate === endDate
    ? formatDate(startDate)
    : `${formatDate(startDate)} to ${formatDate(endDate)}`
}
