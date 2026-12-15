import { z } from 'zod'
import { ItinerarySchema, type Itinerary } from '../../shared/itinerary'
import { PlanError, categoryFromStatus } from './errors'

// The itinerary shape as JSON Schema, which ChatGPT-style providers use to
// answer in exactly this shape. Made once. "$schema" is left out because
// some providers reject it.
const { $schema: _ignored, ...ITINERARY_JSON_SCHEMA } = z.toJSONSchema(ItinerarySchema) as Record<
  string,
  unknown
>

// One connector for every provider that speaks the "ChatGPT language":
// OpenAI, Gemini and OpenRouter differ only in their address.
// Throws a PlanError whose message is only a category word, never the key.
export async function planWithChatStyle(
  url: string,
  model: string,
  apiKey: string,
  system: string,
  user: string,
  fetchFn: typeof fetch = fetch,
): Promise<Itinerary> {
  let response: Response
  try {
    response = await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: { name: 'itinerary', strict: true, schema: ITINERARY_JSON_SCHEMA },
        },
      }),
    })
  } catch {
    throw new PlanError('other') // the network failed; its message is not kept
  }

  if (!response.ok) {
    // Gemini reports a bad key as 400 rather than 401, so for a 400 only,
    // the reply is checked for the words "API key". It is never logged,
    // shown or returned, because it can repeat part of the key.
    if (response.status === 400) {
      const text = await response.text().catch(() => '')
      if (/api[\s_-]?key/i.test(text.slice(0, 2000))) throw new PlanError('key-rejected')
    }
    throw new PlanError(categoryFromStatus(response.status))
  }

  let content: unknown
  try {
    const body = (await response.json()) as { choices?: { message?: { content?: unknown } }[] }
    content = body.choices?.[0]?.message?.content
  } catch {
    throw new PlanError('bad-shape')
  }
  if (typeof content !== 'string') throw new PlanError('bad-shape')

  let parsed: unknown
  try {
    parsed = JSON.parse(content)
  } catch {
    throw new PlanError('bad-shape')
  }
  const result = ItinerarySchema.safeParse(parsed)
  if (!result.success) throw new PlanError('bad-shape')
  return result.data
}
