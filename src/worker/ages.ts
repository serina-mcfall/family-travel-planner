// Approximate age: we only store birth years, so this can be one year out.
export function ageInTripYear(birthYear: number, startDate: string): number {
  const tripYear = Number(startDate.slice(0, 4))
  return tripYear - birthYear
}
