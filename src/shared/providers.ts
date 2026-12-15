import type { Provider } from './types'

// What the app knows about each provider. Checked in each provider's docs
// on 2026-12-15; model names change often, so people can type their own.
// chatUrl is null for Claude, which uses its own connector.
export const PROVIDER_INFO: Record<
  Provider,
  { name: string; defaultModel: string; chatUrl: string | null }
> = {
  claude: { name: 'Claude', defaultModel: 'claude-opus-5-5', chatUrl: null },
  openai: {
    name: 'ChatGPT',
    defaultModel: 'gpt-6.3-astra',
    chatUrl: 'https://api.openai.com/v1/chat/completions',
  },
  gemini: {
    name: 'Gemini',
    defaultModel: 'gemini-3.8-flash',
    chatUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
  },
  openrouter: {
    name: 'OpenRouter',
    defaultModel: 'openrouter/auto',
    chatUrl: 'https://openrouter.ai/api/v1/chat/completions',
  },
}
