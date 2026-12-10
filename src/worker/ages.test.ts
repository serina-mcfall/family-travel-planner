import { describe, it, expect } from 'vitest'
import { ageInTripYear } from './ages'

describe('ageInTripYear', () => {
  it('subtracts the birth year from the trip year', () => {
    expect(ageInTripYear(2014, '2027-01-04')).toBe(13)
  })

  it('uses the start year when a trip runs from December into January', () => {
    expect(ageInTripYear(2014, '2026-12-30')).toBe(12)
  })

  it('gives 0 for someone born in the trip year', () => {
    expect(ageInTripYear(2027, '2027-03-01')).toBe(0)
  })
})
