# Family Travel Planner — Bring Your Own AI

**Date:** 2026-12-15
**Status:** Approved in brainstorming, awaiting implementation plan
**Branch:** `bring-your-own-ai`
**Builds on:** [the first design](2026-12-11-family-travel-planner-design.md) and the later specs, which stay in force; and the family sign-ins set up in Cloudflare Access on 2026-12-15 (Google login, a "Family" policy)

## Purpose

Each signed-in person plans with **their own AI provider and key**, so the app isn't locked to Claude and Serina stops paying for everyone's plans. Serina keeps using the family Claude key with no setup.

## Decisions

| Decision | Choice | Why |
|---|---|---|
| No AI set up | The family Claude key works **for Serina only**; everyone else is asked to add their own | Serina keeps planning with no setup; nobody else spends her money |
| Where keys live | **Only in the person's browser** (`localStorage`), sent with each plan request | The app never stores anyone's key |
| Providers | **Claude, ChatGPT (OpenAI), Gemini (Google), OpenRouter** | Covers what most people have; OpenRouter reaches almost every other model |
| Model | **Pre-filled per provider, changeable** | Simple by default; model names change too often for a fixed list |
| Where it's set up | **A "Your AI" note on the Plan screen** | Seen exactly when it matters, always shows whose AI a plan will use |
| How requests flow | **The Worker passes the request to the person's AI**, then forgets the key | Instructions, checking and totals stay in one place; two small connectors cover all four providers |

## The request

Shared type (`src/shared/types.ts`):

```ts
export const PROVIDERS = ['claude', 'openai', 'gemini', 'openrouter'] as const
export type Provider = (typeof PROVIDERS)[number]

export interface AiChoice {
  provider: Provider
  model: string
  apiKey: string
}
```

`POST /api/plan` accepts `{ ...trip, ai?: AiChoice }`. The trip fields and their validation are unchanged.

The Worker decides:

1. **`ai` present** → validate it, then plan with that provider, model and key.
2. **`ai` absent and the person is the owner** → plan with the family Claude key (`ANTHROPIC_API_KEY`) and the current default model, exactly as today.
3. **`ai` absent and anyone else** → `400 { errors: { ai: "Add your AI to start planning." } }`. No provider is called.

New route: `GET /api/me` → `200 { canUseFamilyKey: boolean }`.

### Validation (`validateAiChoice`, a pure function)

| Field | Rule | Message |
|---|---|---|
| `provider` | one of `PROVIDERS` | "Please choose an AI provider." |
| `model` | trimmed, 1–100 characters | "Please enter a model name." |
| `apiKey` | 10–300 characters, no whitespace | "That doesn't look like an API key. Please paste it again." |

A body whose `ai` isn't an object answers `errors.ai`. Errors never repeat the key back.

## Knowing who's asking

- Cloudflare Access adds a signed token to every signed-in request (`Cf-Access-Jwt-Assertion`). The Worker **verifies its signature** against the team's public keys (`https://misty-dust-df25.cloudflareaccess.com/cdn-cgi/access/certs`), checks the audience (`ACCESS_AUD`) and expiry, and only then reads the email.
- **Owner:** the verified email, lower-cased, equals `OWNER_EMAIL` (lower-cased).
- **Fails closed:** a missing, invalid or expired token, or a missing `ACCESS_AUD` or `OWNER_EMAIL`, means "not the owner".
- **Local development:** the `dev:api` script passes a dev-only variable (`DEV_TREAT_AS_OWNER=true`) to `wrangler dev`. It is never set in `wrangler.jsonc` or on the live Worker.
- `OWNER_EMAIL` and `ACCESS_AUD` are stored with `wrangler secret put`, so neither appears in the repository.

## The two connectors (`src/worker/ai/`)

A common shape:

```ts
type Connector = (choice: { model: string; apiKey: string }, system: string, user: string) => Promise<Itinerary>
```

1. **Claude** — the existing Anthropic SDK call (`messages.parse` with `zodOutputFormat(ItinerarySchema)`), with the model taken from the choice. Existing refusal, cut-off and shape checks stay.
2. **ChatGPT-style** — one `fetch` to `<base URL>/chat/completions` with the system and user messages and a JSON-schema response format built from `ItinerarySchema`. The reply's content is parsed as JSON and checked with `ItinerarySchema.safeParse`.

| Provider | Base URL and default model |
|---|---|
| `openai` | OpenAI's API |
| `gemini` | Google's OpenAI-compatible endpoint |
| `openrouter` | OpenRouter's API; default model `openrouter/auto` |

The exact base URLs, the JSON-schema request format each accepts, and the current default model names for Claude, OpenAI and Gemini are **looked up in each provider's documentation when the implementation plan is written**, and recorded there.

`buildTripMessage` and the standing rules are shared by both connectors. Day and trip totals are still worked out by `sumCosts` on the page, never by the AI.

## Errors

Messages are ours; provider error text is never shown, logged or returned, because it can echo part of a key.

| Cause | Status | Message |
|---|---|---|
| Key rejected (401/403) | 502 | "That AI key didn't work. Check it under Change." |
| Out of credit or rate-limited (402/429) | 502 | "Your AI account is out of credit or busy. Try again shortly." |
| Model not found (404) | 502 | "That model wasn't found. Check its name under Change." |
| Reply not in the itinerary shape | 502 | "That AI's plan didn't come back in the right shape. Try again, or try a different model." |
| Anything else | 502 | "Couldn't create a plan this time, please try again." |

Logs record only the provider name and the category above (for example `Plan failed: openai key-rejected`).

## The Plan screen

A **"Your AI"** note above the trip form:

| Situation | Text | Button |
|---|---|---|
| Owner, nothing saved in this browser | "Planning with: the family Claude key" | **Change** |
| Anyone with an AI saved in this browser | "Planning with: ChatGPT · gpt-…" (provider name and model) | **Change** |
| Anyone else, nothing saved | "Add your AI to start planning." | **Add your AI** |

**Change / Add your AI** opens a small form in place:

- **Provider** — a `<select>`: Claude, ChatGPT, Gemini, OpenRouter. Choosing one fills **Model** with that provider's default (unless the person has typed their own).
- **Model** — a text box.
- **API key** — `type="password"`, `autocomplete="off"`, with a **Show / Hide** toggle (`aria-pressed`).
- The line: "Your key stays in this browser on this device. The app never stores it."
- **Save in this browser**, **Cancel**, and (when something is saved) **Forget my AI**.

Saved under one `localStorage` key, `family-travel-planner.ai`, as `{ provider, model, apiKey }`. Unreadable or invalid stored data is ignored as if nothing were saved. "Plan my trip" sends `ai` only when something is saved.

If someone without an AI presses **Plan my trip**, the "Add your AI to start planning." message shows beside the note and focus moves to **Add your AI**.

## Accessibility

Everything in the earlier specs still applies. In addition:

- Visible labels; a native `<select>`; errors beside fields with `aria-invalid` and `aria-describedby`, focus on the first.
- "Saved your AI." and "Forgot your AI." are announced.
- After Save, Cancel or Forget, focus returns to **Change** or **Add your AI**.
- The Show / Hide toggle is a real `<button>` with `aria-pressed` and `aria-controls`.

## Testing

**Automated, test first:**

- `validateAiChoice`: each provider; trimmed model; boundaries (1 and 100, 10 and 300); whitespace in a key; missing and non-object `ai`; no error message contains the key.
- Owner check: valid token for the owner; valid token for someone else; missing token; bad signature; wrong audience; expired; missing `OWNER_EMAIL` or `ACCESS_AUD`; the dev variable. Tests use a locally generated key pair, never real tokens.
- The ChatGPT-style connector against a fake `fetch`: a good reply; JSON that doesn't fit the shape; each error status mapped to its message; **the key appears in no thrown message and no log line**.
- The plan route's three decisions (their AI, owner fallback, refused), with fake connectors.

**Real-browser checklist:** the three note states; save, change and forget; Show / Hide; errors; keyboard only; phone width; one real plan with the family Claude key. A real ChatGPT, Gemini or OpenRouter plan is left to Serina or Gavin with their own key.

The existing 77 tests must keep passing.

## Going live

With Serina's approval: `wrangler secret put OWNER_EMAIL` and `wrangler secret put ACCESS_AUD` (the Access application's audience tag), then merge, deploy, push, and check the lock. No database change.

## Not in this version

- Keys that follow a person across devices.
- Spending limits per person.
- A pick-list of models.
- Using one person's AI for someone else's plan.

## Who writes what

As before: Claude builds each task and pauses for Serina's review before every commit.
