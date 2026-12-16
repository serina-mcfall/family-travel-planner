import type { PlaceMatch } from '../shared/types'

// Open-Meteo's free place search: https://open-meteo.com/en/docs/geocoding-api
// Free for non-commercial use; the map credits it (CC BY 4.0).
const SEARCH_URL = 'https://geocoding-api.open-meteo.com/v1/search'

// The parts of one Open-Meteo match we use. Anything may be missing.
interface Match {
  name?: unknown
  latitude?: unknown
  longitude?: unknown
  country?: unknown
  country_code?: unknown
  admin1?: unknown
}

const text = (value: unknown) => (typeof value === 'string' ? value : '')

// Up to five places matching a name. Never throws: any failure is { ok: false },
// so the route can say "couldn't search" without crashing.
export async function searchPlaces(
  q: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ ok: true; places: PlaceMatch[] } | { ok: false }> {
  const url = new URL(SEARCH_URL)
  url.search = new URLSearchParams({ name: q, count: '5', language: 'en', format: 'json' }).toString()

  try {
    const response = await fetchFn(url)
    if (!response.ok) return { ok: false }
    const body = (await response.json()) as { results?: Match[] }
    // No `results` key means nothing was found.
    const places = (body.results ?? []).flatMap((match): PlaceMatch[] => {
      const name = text(match.name)
      const { latitude: lat, longitude: lon } = match
      if (!name || typeof lat !== 'number' || typeof lon !== 'number') return []
      const region = text(match.admin1)
      const country = text(match.country)
      // "Banff, Alberta, Canada", but "Singapore, Singapore", not three times.
      const parts = [name, region !== name ? region : '', country].filter(Boolean)
      return [{ label: parts.join(', '), lat, lon, country, countryCode: text(match.country_code) }]
    })
    return { ok: true, places }
  } catch {
    return { ok: false }
  }
}
