import { PROVIDERS, type AiChoice, type Provider } from '../shared/types'

// Where someone's own AI is kept: only in this browser, on this device.
const STORAGE_KEY = 'family-travel-planner.ai'

export type AiField = 'provider' | 'model' | 'apiKey'

// The same rules as the Worker's validateAiChoice, for quick messages here.
// (The Worker checks again; its file pulls in Zod, which stays out of the page.)
export function aiChoiceErrors(
  provider: string,
  model: string,
  apiKey: string,
): Partial<Record<AiField, string>> {
  const errors: Partial<Record<AiField, string>> = {}
  if (!PROVIDERS.includes(provider as Provider)) errors.provider = 'Please choose an AI provider.'
  const trimmed = model.trim()
  if (trimmed.length < 1 || trimmed.length > 100) errors.model = 'Please enter a model name.'
  if (apiKey.length < 10 || apiKey.length > 300 || /\s/.test(apiKey)) {
    errors.apiKey = "That doesn't look like an API key. Please paste it again."
  }
  return errors
}

// The saved AI, or null if there's nothing usable (missing, unreadable, or
// not passing the checks above).
export function loadAi(): AiChoice | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null) return null
    const { provider, model, apiKey } = value as Record<string, unknown>
    if (typeof provider !== 'string' || typeof model !== 'string' || typeof apiKey !== 'string') {
      return null
    }
    if (Object.keys(aiChoiceErrors(provider, model, apiKey)).length > 0) return null
    return { provider: provider as Provider, model: model.trim(), apiKey }
  } catch {
    return null
  }
}

export function saveAi(choice: AiChoice): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(choice))
}

export function forgetAi(): void {
  localStorage.removeItem(STORAGE_KEY)
}
