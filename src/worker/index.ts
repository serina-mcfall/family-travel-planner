import { readProfiles, writeProfiles } from './profiles'
import { isRecord, validateProfiles } from './validate'

interface Env {
  FAMILY: KVNamespace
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
