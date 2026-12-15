// Why a plan failed, in a few fixed words. A PlanError's message is only its
// category, so it can never carry a key or a provider's own error text
// (which sometimes repeats part of a key).
export type PlanFailure = 'key-rejected' | 'no-credit' | 'model-not-found' | 'bad-shape' | 'other'

export class PlanError extends Error {
  constructor(public readonly category: PlanFailure) {
    super(category)
    this.name = 'PlanError'
  }
}

// What people see, word for word from the spec.
export const PLAN_MESSAGES: Record<PlanFailure, string> = {
  'key-rejected': "That AI key didn't work. Check it under Change.",
  'no-credit': 'Your AI account is out of credit or busy. Try again shortly.',
  'model-not-found': "That model wasn't found. Check its name under Change.",
  'bad-shape': "That AI's plan didn't come back in the right shape. Try again, or try a different model.",
  other: "Couldn't create a plan this time, please try again.",
}

// Turns a provider's HTTP status into a category.
export function categoryFromStatus(status: number): PlanFailure {
  if (status === 401 || status === 403) return 'key-rejected'
  if (status === 402 || status === 429) return 'no-credit'
  if (status === 404) return 'model-not-found'
  return 'other'
}
