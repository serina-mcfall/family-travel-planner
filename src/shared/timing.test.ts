import { describe, it, expect } from 'vitest'
import { localToday, tripTiming } from './timing'

// "Today" is fixed, so these tests never depend on the real date.
const TODAY = '2027-01-10'

describe('tripTiming', () => {
  it.each([
    ['on the trip now', '2027-01-08', '2027-01-12', 'upcoming', 'now'],
    ['the trip ends today', '2027-01-05', '2027-01-10', 'upcoming', 'now'],
    ['a one-day trip today', '2027-01-10', '2027-01-10', 'upcoming', 'now'],
    ['starts tomorrow', '2027-01-11', '2027-01-12', 'upcoming', 'tomorrow'],
    ['starts in 5 days', '2027-01-15', '2027-01-16', 'upcoming', 'in 5 days'],
    ['starts in 13 days', '2027-01-23', '2027-01-24', 'upcoming', 'in 13 days'],
    ['starts in 14 days', '2027-01-24', '2027-01-25', 'upcoming', 'in 2 weeks'],
    ['starts in 20 days', '2027-01-30', '2027-01-31', 'upcoming', 'in 2 weeks'],
    ['starts in 21 days', '2027-01-31', '2027-02-01', 'upcoming', 'in 3 weeks'],
    ['ended yesterday', '2027-01-05', '2027-01-09', 'past', ''],
  ])('%s', (_name, start, end, group, label) => {
    expect(tripTiming(start, end, TODAY)).toEqual({ group, label })
  })
})

describe('localToday', () => {
  it('gives the date as YYYY-MM-DD', () => {
    expect(localToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})
