import { describe, it, expect } from 'vitest'
import { searchPlaces } from './geocode'

// A fake fetch that records the address it was called with.
function fakeFetch(reply: () => Promise<Response>) {
  const calls: string[] = []
  const fn = (async (input: RequestInfo | URL) => {
    calls.push(String(input))
    return reply()
  }) as typeof fetch
  return { fn, calls }
}

const banff = {
  name: 'Banff',
  latitude: 51.17622,
  longitude: -115.56982,
  country: 'Canada',
  country_code: 'CA',
  admin1: 'Alberta',
}
const singapore = {
  name: 'Singapore',
  latitude: 1.28967,
  longitude: 103.85007,
  country: 'Singapore',
  country_code: 'SG',
  admin1: 'Singapore',
}

describe('searchPlaces', () => {
  it('asks Open-Meteo for five English matches for the name', async () => {
    const { fn, calls } = fakeFetch(async () => Response.json({}))
    await searchPlaces("St. John's & Co", fn)
    const url = new URL(calls[0])
    expect(url.origin + url.pathname).toBe('https://geocoding-api.open-meteo.com/v1/search')
    expect(url.searchParams.get('name')).toBe("St. John's & Co")
    expect(url.searchParams.get('count')).toBe('5')
    expect(url.searchParams.get('language')).toBe('en')
    expect(url.searchParams.get('format')).toBe('json')
  })

  it('turns matches into places with a readable label', async () => {
    const { fn } = fakeFetch(async () => Response.json({ results: [banff, singapore] }))
    expect(await searchPlaces('Banff', fn)).toEqual({
      ok: true,
      places: [
        { label: 'Banff, Alberta, Canada', lat: 51.17622, lon: -115.56982, country: 'Canada', countryCode: 'CA' },
        { label: 'Singapore, Singapore', lat: 1.28967, lon: 103.85007, country: 'Singapore', countryCode: 'SG' },
      ],
    })
  })

  it('copes with a match missing its region, country or code', async () => {
    const { fn } = fakeFetch(async () =>
      Response.json({ results: [{ name: 'Point Nemo', latitude: -48.88, longitude: -123.39 }] }),
    )
    expect(await searchPlaces('Point Nemo', fn)).toEqual({
      ok: true,
      places: [{ label: 'Point Nemo', lat: -48.88, lon: -123.39, country: '', countryCode: '' }],
    })
  })

  it('finds nothing when the reply has no results', async () => {
    const { fn } = fakeFetch(async () => Response.json({ generationtime_ms: 0.5 }))
    expect(await searchPlaces('Zzqxw', fn)).toEqual({ ok: true, places: [] })
  })

  it('reports a failure for an error status', async () => {
    const { fn } = fakeFetch(async () => new Response('oops', { status: 500 }))
    expect(await searchPlaces('Banff', fn)).toEqual({ ok: false })
  })

  it('reports a failure when the network is down', async () => {
    const { fn } = fakeFetch(async () => {
      throw new TypeError('fetch failed')
    })
    expect(await searchPlaces('Banff', fn)).toEqual({ ok: false })
  })
})
