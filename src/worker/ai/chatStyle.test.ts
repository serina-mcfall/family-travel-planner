import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Itinerary } from '../../shared/itinerary'
import { PlanError, type PlanFailure } from './errors'
import { planWithChatStyle } from './chatStyle'

const URL = 'https://ai.example.com/v1/chat/completions'
const KEY = 'sk-test-SECRET-0123456789'

const itinerary: Itinerary = {
  title: 'Windy Wellington',
  summary: 'A day of museums.',
  days: [
    {
      date: '2027-01-13',
      theme: 'Museums',
      activities: [
        {
          time: '09:00',
          title: 'Te Papa',
          description: 'Big museum.',
          familyNotes: 'Free entry.',
          estimatedCost: 0,
        },
      ],
    },
  ],
  tips: ['Bring a jacket.'],
}

// A pretend provider: records what was sent and answers with `reply`.
function fakeFetch(reply: Response | Error) {
  const calls: { url: string; init: RequestInit }[] = []
  const fetchFn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    if (reply instanceof Error) throw reply
    return reply
  }) as unknown as typeof fetch
  return { fetchFn, calls }
}

function chatReply(content: string): Response {
  return Response.json({ choices: [{ message: { role: 'assistant', content } }] })
}

function plan(fetchFn: typeof fetch) {
  return planWithChatStyle(URL, 'test-model', KEY, 'Be helpful.', 'Plan Wellington.', fetchFn)
}

// Runs a plan expected to fail, and returns the error.
async function failure(fetchFn: typeof fetch): Promise<unknown> {
  try {
    await plan(fetchFn)
  } catch (error) {
    return error
  }
  throw new Error('Expected the plan to fail')
}

afterEach(() => vi.restoreAllMocks())

describe('planWithChatStyle', () => {
  it('returns the itinerary from a good reply', async () => {
    const { fetchFn } = fakeFetch(chatReply(JSON.stringify(itinerary)))
    expect(await plan(fetchFn)).toEqual(itinerary)
  })

  it('sends the key, model, messages and the itinerary shape', async () => {
    const { fetchFn, calls } = fakeFetch(chatReply(JSON.stringify(itinerary)))
    await plan(fetchFn)

    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe(URL)
    const headers = new Headers(calls[0].init.headers)
    expect(headers.get('Authorization')).toBe(`Bearer ${KEY}`)

    const body = JSON.parse(String(calls[0].init.body))
    expect(body.model).toBe('test-model')
    expect(body.messages).toEqual([
      { role: 'system', content: 'Be helpful.' },
      { role: 'user', content: 'Plan Wellington.' },
    ])
    expect(body.response_format.type).toBe('json_schema')
    expect(body.response_format.json_schema.strict).toBe(true)
    expect(body.response_format.json_schema.schema.additionalProperties).toBe(false)
    expect(body.response_format.json_schema.schema.$schema).toBeUndefined()
  })

  it('treats a reply that is not JSON as the wrong shape', async () => {
    const { fetchFn } = fakeFetch(chatReply('Here is your plan!'))
    const error = await failure(fetchFn)
    expect(error).toBeInstanceOf(PlanError)
    expect((error as PlanError).category).toBe('bad-shape')
  })

  it('treats JSON missing days as the wrong shape', async () => {
    const { days: _days, ...noDays } = itinerary
    const { fetchFn } = fakeFetch(chatReply(JSON.stringify(noDays)))
    expect(((await failure(fetchFn)) as PlanError).category).toBe('bad-shape')
  })

  it('treats a reply with no message as the wrong shape', async () => {
    const { fetchFn } = fakeFetch(Response.json({ choices: [] }))
    expect(((await failure(fetchFn)) as PlanError).category).toBe('bad-shape')
  })

  const statuses: [number, PlanFailure][] = [
    [401, 'key-rejected'],
    [403, 'key-rejected'],
    [402, 'no-credit'],
    [429, 'no-credit'],
    [404, 'model-not-found'],
    [500, 'other'],
  ]
  for (const [status, category] of statuses) {
    it(`maps HTTP ${status} to ${category}`, async () => {
      const { fetchFn } = fakeFetch(new Response('nope', { status }))
      expect(((await failure(fetchFn)) as PlanError).category).toBe(category)
    })
  }

  it('maps a 400 that says the API key is invalid to key-rejected (how Gemini reports it)', async () => {
    const body = JSON.stringify({ error: { code: 400, message: 'Please pass a valid API key' } })
    const { fetchFn } = fakeFetch(new Response(body, { status: 400 }))
    expect(((await failure(fetchFn)) as PlanError).category).toBe('key-rejected')
  })

  it('maps any other 400 to other', async () => {
    const body = JSON.stringify({ error: { message: 'Invalid schema for response_format' } })
    const { fetchFn } = fakeFetch(new Response(body, { status: 400 }))
    expect(((await failure(fetchFn)) as PlanError).category).toBe('other')
  })

  it('maps a network failure to other', async () => {
    const { fetchFn } = fakeFetch(new TypeError('network down'))
    expect(((await failure(fetchFn)) as PlanError).category).toBe('other')
  })

  it('never puts the key in an error or a log, even when the provider repeats it', async () => {
    const logged: string[] = []
    const record = (...parts: unknown[]) => logged.push(parts.map(String).join(' '))
    vi.spyOn(console, 'error').mockImplementation(record)
    vi.spyOn(console, 'log').mockImplementation(record)
    vi.spyOn(console, 'warn').mockImplementation(record)

    // Some providers echo part of a bad key back in their error text.
    const replies: (Response | Error)[] = [
      new Response(`Incorrect API key provided: ${KEY}`, { status: 401 }),
      new Response(JSON.stringify({ error: { message: `key ${KEY} out of credit` } }), {
        status: 429,
      }),
      new Response(`API key not valid: ${KEY}`, { status: 400 }),
      new Error(`connect failed for ${KEY}`),
      chatReply(`not json ${KEY}`),
    ]
    for (const reply of replies) {
      const error = await failure(fakeFetch(reply).fetchFn)
      expect(String(error)).not.toContain(KEY)
      expect((error as Error).message).not.toContain(KEY)
      expect(JSON.stringify(error)).not.toContain(KEY)
    }
    expect(logged.join('\n')).not.toContain(KEY)
  })
})
