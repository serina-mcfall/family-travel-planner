import { describe, expect, it } from 'vitest'
import type { Itinerary } from '../shared/itinerary'
import type { Profile } from '../shared/types'
import { PlanError } from './ai/errors'
import { handlePlan, type Planners } from './planRoute'

const FAMILY_KEY = 'sk-ant-FAMILY-0123456789'
const THEIR_KEY = 'sk-THEIRS-0123456789abc'

const profiles: Profile[] = [
  { id: 'p_a', name: 'Mia', birthYear: 2014 },
  { id: 'p_b', name: 'Dad', birthYear: 1978 },
]

const trip = {
  destination: 'Rotorua',
  startDate: '2027-01-04',
  endDate: '2027-01-05',
  travellerIds: ['p_a'],
  budgetLevel: 'mid',
}

const itinerary: Itinerary = {
  title: 'Rotorua',
  summary: 'Geysers.',
  days: [],
  tips: [],
}

// Pretend connectors that record how they were called.
function fakePlanners(fail?: unknown) {
  const calls: { connector: string; args: unknown[] }[] = []
  const logs: string[] = []
  const answer = async (connector: string, args: unknown[]) => {
    calls.push({ connector, args })
    if (fail) throw fail
    return itinerary
  }
  const planners: Planners = {
    claude: (...args) => answer('claude', args),
    chatStyle: (...args) => answer('chatStyle', args),
    log: (line) => logs.push(line),
  }
  return { planners, calls, logs }
}

describe('handlePlan', () => {
  it("plans with someone's own ChatGPT-style AI", async () => {
    const { planners, calls } = fakePlanners()
    const ai = { provider: 'openai', model: 'gpt-6.3-astra', apiKey: THEIR_KEY }
    const result = await handlePlan({ ...trip, ai }, profiles, false, FAMILY_KEY, planners)

    expect(result).toEqual({ status: 200, body: { itinerary } })
    expect(calls).toHaveLength(1)
    expect(calls[0].connector).toBe('chatStyle')
    expect(calls[0].args.slice(0, 3)).toEqual([
      'https://api.openai.com/v1/chat/completions',
      'gpt-6.3-astra',
      THEIR_KEY,
    ])
  })

  it("plans with someone's own Claude key, never the family key", async () => {
    const { planners, calls } = fakePlanners()
    const ai = { provider: 'claude', model: 'claude-opus-5-5', apiKey: THEIR_KEY }
    await handlePlan({ ...trip, ai }, profiles, true, FAMILY_KEY, planners)

    expect(calls[0].connector).toBe('claude')
    expect(calls[0].args.slice(0, 2)).toEqual(['claude-opus-5-5', THEIR_KEY])
  })

  it('lets the owner plan with the family Claude key', async () => {
    const { planners, calls } = fakePlanners()
    const result = await handlePlan(trip, profiles, true, FAMILY_KEY, planners)

    expect(result.status).toBe(200)
    expect(calls[0].connector).toBe('claude')
    expect(calls[0].args.slice(0, 2)).toEqual(['claude-opus-5-5', FAMILY_KEY])
  })

  it('asks anyone else to add their AI, and calls nothing', async () => {
    const { planners, calls } = fakePlanners()
    const result = await handlePlan(trip, profiles, false, FAMILY_KEY, planners)

    expect(result).toEqual({
      status: 400,
      body: { errors: { ai: 'Add your AI to start planning.' } },
    })
    expect(calls).toHaveLength(0)
  })

  it('rejects a bad AI choice, and calls nothing', async () => {
    const { planners, calls } = fakePlanners()
    const ai = { provider: 'skynet', model: '', apiKey: THEIR_KEY }
    const result = await handlePlan({ ...trip, ai }, profiles, true, FAMILY_KEY, planners)

    expect(result.status).toBe(400)
    expect(result.body).toEqual({
      errors: { provider: 'Please choose an AI provider.', model: 'Please enter a model name.' },
    })
    expect(calls).toHaveLength(0)
  })

  it("keeps today's trip errors, and calls nothing", async () => {
    const { planners, calls } = fakePlanners()
    const result = await handlePlan({ ...trip, destination: '' }, profiles, true, FAMILY_KEY, planners)

    expect(result.status).toBe(400)
    expect(Object.keys((result.body as { errors: object }).errors)).toContain('destination')
    expect(calls).toHaveLength(0)
  })

  it('only sends the chosen travellers to the AI', async () => {
    const { planners, calls } = fakePlanners()
    await handlePlan(trip, profiles, true, FAMILY_KEY, planners)
    const user = String(calls[0].args[3])
    expect(user).toContain('Mia')
    expect(user).not.toContain('Dad')
  })

  it('turns a PlanError into its friendly message and a category-only log line', async () => {
    const { planners, logs } = fakePlanners(new PlanError('key-rejected'))
    const ai = { provider: 'openai', model: 'gpt-6.3-astra', apiKey: THEIR_KEY }
    const result = await handlePlan({ ...trip, ai }, profiles, false, FAMILY_KEY, planners)

    expect(result).toEqual({
      status: 502,
      body: { error: "That AI key didn't work. Check it under Change." },
    })
    expect(logs).toEqual(['Plan failed: openai key-rejected'])
  })

  it('never passes on an unexpected error that contains a key', async () => {
    const { planners, logs } = fakePlanners(new Error(`boom ${THEIR_KEY} ${FAMILY_KEY}`))
    const ai = { provider: 'gemini', model: 'gemini-3.8-flash', apiKey: THEIR_KEY }
    const result = await handlePlan({ ...trip, ai }, profiles, false, FAMILY_KEY, planners)

    expect(result).toEqual({
      status: 502,
      body: { error: "Couldn't create a plan this time, please try again." },
    })
    expect(logs).toEqual(['Plan failed: gemini other'])
    const everything = JSON.stringify(result) + logs.join('\n')
    expect(everything).not.toContain(THEIR_KEY)
    expect(everything).not.toContain(FAMILY_KEY)
  })
})
