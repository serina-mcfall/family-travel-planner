export type BudgetLevel = 'budget' | 'mid' | 'splurge'

export interface Profile {
  id: string
  name: string
  birthYear: number
  dietary?: string
  access?: string
  interests?: string
}

export interface TripRequest {
  destination: string
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
  travellerIds: string[]
  budgetLevel: BudgetLevel
  notes?: string
}

// Either the checked value, or one message per field name
export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: Record<string, string> }
