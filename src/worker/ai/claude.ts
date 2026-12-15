import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { ItinerarySchema, type Itinerary } from '../../shared/itinerary'
import { PlanError, categoryFromStatus } from './errors'

// Asks Claude for an itinerary in exactly the itinerary shape.
// Throws a PlanError whose message is only a category word, never the key.
export async function planWithClaude(
  model: string,
  apiKey: string,
  system: string,
  user: string,
): Promise<Itinerary> {
  const client = new Anthropic({ apiKey })
  let response
  try {
    response = await client.messages.parse({
      model,
      max_tokens: 16000,
      system,
      messages: [{ role: 'user', content: user }],
      output_config: { format: zodOutputFormat(ItinerarySchema) },
    })
  } catch (error) {
    // Keep only the status; the SDK's own message is never passed on.
    if (error instanceof Anthropic.APIError && typeof error.status === 'number') {
      throw new PlanError(categoryFromStatus(error.status))
    }
    throw new PlanError('other')
  }

  if (response.stop_reason === 'refusal') throw new PlanError('other') // Claude declined
  if (response.stop_reason === 'max_tokens') throw new PlanError('bad-shape') // cut off
  if (response.parsed_output === null) throw new PlanError('bad-shape')
  return response.parsed_output
}
