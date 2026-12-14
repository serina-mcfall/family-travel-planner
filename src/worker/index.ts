import Anthropic from '@anthropic-ai/sdk'
import { generateItinerary } from './plan'
import { readProfiles, writeProfiles } from './profiles'
import { isRecord, validateProfiles, validateTripRequest } from './validate'

const PLAN_FAILED = "Couldn't create a plan this time, please try again."

interface Env {
  FAMILY: KVNamespace
  DB: D1Database
  ANTHROPIC_API_KEY: string
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const route = `${request.method} ${url.pathname}`

    if (route === 'GET /api/health') {
      return Response.json({ ok: true })
    }

    if (route === 'GET /api/profiles') {
      const profiles = await readProfiles(env.FAMILY)
      return Response.json({ profiles })
    }

    if (route === 'PUT /api/profiles') {
      const body = await readJson(request)
      const result = validateProfiles(isRecord(body) ? body.profiles : undefined)
      if (!result.ok) {
        return Response.json({ errors: result.errors }, { status: 400 })
      }
      await writeProfiles(env.FAMILY, result.value)
      return Response.json({ profiles: result.value })
    }

    if (route === 'POST /api/plan') {
      const profiles = await readProfiles(env.FAMILY)
      const result = validateTripRequest(
        await readJson(request),
        profiles.map((person) => person.id),
      )
      if (!result.ok) {
        return Response.json({ errors: result.errors }, { status: 400 })
      }

      const trip = result.value
      const travellers = profiles.filter((person) => trip.travellerIds.includes(person.id))
      try {
        const itinerary = await generateItinerary(env.ANTHROPIC_API_KEY, trip, travellers)
        return Response.json({ itinerary })
      } catch (error) {
        // Log a short description only: never the key or the full request.
        if (error instanceof Anthropic.APIError) {
          console.error(`Plan failed: Claude API error ${error.status ?? 'no status'}`)
        } else {
          console.error(`Plan failed: ${error instanceof Error ? error.message : 'unknown error'}`)
        }
        return Response.json({ error: PLAN_FAILED }, { status: 502 })
      }
    }

    return Response.json({ error: 'Not found' }, { status: 404 })
  },
}

// A body that isn't valid JSON becomes undefined, so validation rejects it
// with a 400 instead of the Worker crashing.
async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json()
  } catch {
    return undefined
  }
}
