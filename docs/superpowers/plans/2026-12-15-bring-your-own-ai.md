# Bring Your Own AI Implementation Plan

> **How this plan is used:** Claude builds each task and pauses for Serina's review before every commit, as in Dream places. Each task ends with tests or a real-browser check. Steps use checkboxes (`- [ ]`).

**Goal:** Each signed-in person plans with their own AI (Claude, ChatGPT, Gemini or OpenRouter) using a key kept only in their browser; Serina alone can fall back to the family Claude key.

**Architecture:** The browser sends an optional `ai` choice with each plan request. The Worker verifies Cloudflare Access's signed token (with `jose`) to know whether the person is the owner, picks a connector (Claude, or one ChatGPT-style connector for the other three), checks the reply against `ItinerarySchema`, and never stores or echoes the key. A "Your AI" note on the Plan screen saves the choice in `localStorage`.

**Tech stack:** as before, plus `jose` (JWT verification, Workers-compatible). Zod 4's `z.toJSONSchema` builds the JSON schema for ChatGPT-style providers.

**Spec:** [`docs/superpowers/specs/2026-12-15-bring-your-own-ai-design.md`](../specs/2026-12-15-bring-your-own-ai-design.md)

**Branch:** `bring-your-own-ai`. Nothing merges to `main` until Task 6.

## Facts checked in provider docs (2026-12-15)

| Item | Value | Source |
|---|---|---|
| OpenAI endpoint | `https://api.openai.com/v1/chat/completions` | developers.openai.com, Structured Outputs |
| OpenAI default model | `gpt-6.3-astra` | same, current examples |
| Gemini endpoint | `https://generativelanguage.googleapis.com/v1beta/openai/chat/completions` | ai.google.dev/gemini-api/docs/openai |
| Gemini default model | `gemini-3.8-flash` | same |
| OpenRouter endpoint | `https://openrouter.ai/api/v1/chat/completions` | openrouter.ai/docs, Structured Outputs |
| OpenRouter default model | `openrouter/auto` | openrouter.ai/docs, Auto Router |
| Claude default model | `claude-opus-5-5` | unchanged from the app today |
| Structured output (all three ChatGPT-style) | `response_format: { type: "json_schema", json_schema: { name, strict: true, schema } }`; reply JSON in `choices[0].message.content` | all three docs above |
| Zod 4 | `z.toJSONSchema(schema)` gives `additionalProperties: false` and every key `required` | zod.dev JSON Schema |
| Access identity | `ctx.access` is **not** passed to Workers with Static Assets (ours has them), so verify `Cf-Access-Jwt-Assertion` with `jose`: `createRemoteJWKSet(new URL('https://misty-dust-df25.cloudflareaccess.com/cdn-cgi/access/certs'))`, `jwtVerify(token, keys, { issuer: TEAM_DOMAIN, audience: ACCESS_AUD })` | developers.cloudflare.com, Workers ↔ Access; validating JSON |
| Local variable | `wrangler dev --var KEY:VALUE` | Wrangler commands |

## Global constraints

- The API key is never logged, stored on the server, or included in any response or thrown error message. Logs record only `Plan failed: <provider> <category>`.
- Error messages are copied word for word from the spec's Errors table; provider error text is never shown.
- Owner check fails closed: anything missing or invalid means "not the owner".
- `OWNER_EMAIL` and `ACCESS_AUD` are secrets (`wrangler secret put`), never in the repository. `DEV_TREAT_AS_OWNER` exists only in the `dev:api` script.
- The key stays in the browser under `localStorage` key `family-travel-planner.ai`.
- Tests never call a real AI or use real tokens: fake `fetch`, fake connectors, locally generated key pairs.
- Everything from the earlier specs still applies (accessibility, measured colours, errors beside fields, British spelling).
- Changes to an existing test file are declared to the guard hook first. The 77 existing tests keep passing.

## File structure

```
src/shared/types.ts                 + PROVIDERS, Provider, AiChoice              (Task 1)
src/shared/providers.ts             + PROVIDER_INFO (name, default model, URL)   (Task 1)
src/worker/validate.ts + test       + validateAiChoice                          (Task 1)
src/worker/identity.ts + test       isOwner (jose), DEV_TREAT_AS_OWNER           (Task 2)
src/worker/index.ts                 + GET /api/me                                (Task 2)
package.json                        + jose; dev:api passes --var                 (Task 2)
src/worker/ai/errors.ts             PlanError, categories, messages              (Task 3)
src/worker/ai/claude.ts             Claude connector (moved from plan.ts)        (Task 3)
src/worker/ai/chatStyle.ts + test   ChatGPT-style connector                      (Task 3)
src/worker/plan.ts                  keeps STANDING_RULES, buildTripMessage       (Task 3)
src/worker/planRoute.ts + test      the three decisions                          (Task 4)
src/worker/index.ts                 POST /api/plan uses planRoute                (Task 4)
src/client/aiSettings.ts            load / save / forget in localStorage         (Task 5)
src/client/api.ts                   + getMe; requestPlan sends ai                (Task 5)
src/client/components/plan/YourAi.tsx + Plan.module.css   the note and form     (Task 5)
src/client/components/plan/PlanPage.tsx                   shows it; ai errors   (Task 5)
README.md                           + bring your own AI                          (Task 6)
```

---

### Task 1: Types, provider details and `validateAiChoice`, test first

**Files:** modify `src/shared/types.ts`, `src/worker/validate.ts`, `src/worker/validate.test.ts` (declare first); create `src/shared/providers.ts`.

**Produces:**

```ts
// types.ts
export const PROVIDERS = ['claude', 'openai', 'gemini', 'openrouter'] as const
export type Provider = (typeof PROVIDERS)[number]
export interface AiChoice { provider: Provider; model: string; apiKey: string }

// providers.ts
export const PROVIDER_INFO: Record<Provider, { name: string; defaultModel: string; chatUrl: string | null }> = {
  claude:     { name: 'Claude',     defaultModel: 'claude-opus-5-5',  chatUrl: null },
  openai:     { name: 'ChatGPT',    defaultModel: 'gpt-6.3-astra',    chatUrl: 'https://api.openai.com/v1/chat/completions' },
  gemini:     { name: 'Gemini',     defaultModel: 'gemini-3.8-flash', chatUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions' },
  openrouter: { name: 'OpenRouter', defaultModel: 'openrouter/auto',  chatUrl: 'https://openrouter.ai/api/v1/chat/completions' },
}

// validate.ts
export function validateAiChoice(input: unknown): ValidationResult<AiChoice>
```

- [ ] **Step 1: Failing tests** (in `validate.test.ts`):

```ts
describe('validateAiChoice', () => {
  const KEY = 'sk-test-0123456789abcdef'
  const good = { provider: 'openai', model: 'gpt-6.3-astra', apiKey: KEY }

  it('accepts each provider', () => {
    for (const provider of ['claude', 'openai', 'gemini', 'openrouter']) {
      expect(validateAiChoice({ ...good, provider }).ok).toBe(true)
    }
  })

  it('trims the model', () => {
    const result = validateAiChoice({ ...good, model: '  gpt-6.3-astra ' })
    expect(result.ok && result.value.model).toBe('gpt-6.3-astra')
  })

  it('needs a known provider', () => {
    expect(validateAiChoice({ ...good, provider: 'skynet' })).toEqual({
      ok: false, errors: { provider: 'Please choose an AI provider.' },
    })
  })

  it('allows a model of 1 to 100 characters', () => {
    expect(validateAiChoice({ ...good, model: 'a' }).ok).toBe(true)
    expect(validateAiChoice({ ...good, model: 'a'.repeat(100) }).ok).toBe(true)
    for (const model of ['', '   ', 'a'.repeat(101), 7]) {
      expect(validateAiChoice({ ...good, model })).toEqual({
        ok: false, errors: { model: 'Please enter a model name.' },
      })
    }
  })

  it('allows a key of 10 to 300 characters with no spaces', () => {
    expect(validateAiChoice({ ...good, apiKey: 'k'.repeat(10) }).ok).toBe(true)
    expect(validateAiChoice({ ...good, apiKey: 'k'.repeat(300) }).ok).toBe(true)
    for (const apiKey of ['k'.repeat(9), 'k'.repeat(301), 'sk-test 0123456789', `${KEY}\n`, 12345678901]) {
      expect(validateAiChoice({ ...good, apiKey })).toEqual({
        ok: false, errors: { apiKey: "That doesn't look like an API key. Please paste it again." },
      })
    }
  })

  it('rejects a choice that is not an object', () => {
    for (const input of [null, 'openai', [good]]) {
      expect(validateAiChoice(input)).toEqual({
        ok: false, errors: { ai: 'Add your AI to start planning.' },
      })
    }
  })

  it('never repeats the key in an error', () => {
    const result = validateAiChoice({ provider: 'nope', model: '', apiKey: `${KEY} oops` })
    expect(JSON.stringify(result)).not.toContain(KEY)
  })
})
```

- [ ] **Step 2: Watch them fail** (`npx vitest run src/worker/validate.test.ts`: `validateAiChoice is not a function`).

- [ ] **Step 3: The code.** Types and `PROVIDER_INFO` as above. In `validate.ts`:

```ts
// Checks the AI choice sent with a plan. Errors never repeat the key.
export function validateAiChoice(input: unknown): ValidationResult<AiChoice> {
  if (!isRecord(input)) return { ok: false, errors: { ai: 'Add your AI to start planning.' } }
  const errors: Record<string, string> = {}

  const provider = PROVIDERS.find((name) => name === input.provider)
  if (!provider) errors.provider = 'Please choose an AI provider.'

  const model = typeof input.model === 'string' ? input.model.trim() : ''
  if (model.length < 1 || model.length > 100) errors.model = 'Please enter a model name.'

  const apiKey = input.apiKey
  const keyOk = typeof apiKey === 'string' && apiKey.length >= 10 && apiKey.length <= 300 && !/\s/.test(apiKey)
  if (!keyOk) errors.apiKey = "That doesn't look like an API key. Please paste it again."

  if (Object.keys(errors).length > 0 || !provider || !keyOk) return { ok: false, errors }
  return { ok: true, value: { provider, model, apiKey: apiKey as string } }
}
```

- [ ] **Step 4: Pass, then break on purpose:** set the model limit to 101 (boundary test fails), allow whitespace in keys (the key test fails); put both back. `npm test`, typecheck. **Commit.**

---

### Task 2: Knowing who's asking

**Files:** create `src/worker/identity.ts`, `src/worker/identity.test.ts`; modify `src/worker/index.ts`, `package.json`.

**Produces:**

```ts
export const TEAM_DOMAIN = 'https://misty-dust-df25.cloudflareaccess.com'
export interface IdentityEnv { OWNER_EMAIL?: string; ACCESS_AUD?: string; DEV_TREAT_AS_OWNER?: string }
// keys: a jose key set; production passes the remote set, tests a local one.
export async function isOwner(request: Request, env: IdentityEnv, keys: JWTVerifyGetKey): Promise<boolean>
export const accessKeys: JWTVerifyGetKey   // createRemoteJWKSet(new URL(`${TEAM_DOMAIN}/cdn-cgi/access/certs`))
```

Route: `GET /api/me` → `{ canUseFamilyKey: await isOwner(request, env, accessKeys) }`.

- [ ] **Step 1:** `npm install jose`.
- [ ] **Step 2: Failing tests** (`identity.test.ts`). Setup generates an RS256 key pair with `generateKeyPair('RS256')`, exports the public JWK with `kid: 'test'`, and builds `createLocalJWKSet({ keys: [jwk] })`. A helper signs tokens:

```ts
async function token(claims: { email?: string; aud?: string; iss?: string; expSeconds?: number }) {
  return new SignJWT({ email: claims.email ?? 'owner@example.com' })
    .setProtectedHeader({ alg: 'RS256', kid: 'test' })
    .setIssuer(claims.iss ?? TEAM_DOMAIN)
    .setAudience(claims.aud ?? 'aud-123')
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + (claims.expSeconds ?? 300))
    .sign(privateKey)
}
const env = { OWNER_EMAIL: 'Owner@Example.com', ACCESS_AUD: 'aud-123' }
const req = (jwt?: string) => new Request('https://x/api/me', jwt ? { headers: { 'Cf-Access-Jwt-Assertion': jwt } } : {})
```

Tests (each `expect(await isOwner(...)).toBe(...)`):
  - owner's valid token → `true` (email compared case-insensitively)
  - someone else's valid token → `false`
  - no header → `false`
  - token signed by a different key pair → `false`
  - wrong audience → `false`; wrong issuer → `false`
  - expired (`expSeconds: -60`) → `false`
  - `OWNER_EMAIL` missing → `false`; `ACCESS_AUD` missing → `false`
  - `DEV_TREAT_AS_OWNER: 'true'` with no token → `true`; `'yes'` → `false` (only the exact string)

- [ ] **Step 3: Watch them fail.**
- [ ] **Step 4: The code:**

```ts
// Is the person asking the app's owner? Verifies Cloudflare Access's signed
// token before trusting its email. Anything missing or invalid means "no".
export async function isOwner(request: Request, env: IdentityEnv, keys: JWTVerifyGetKey): Promise<boolean> {
  if (env.DEV_TREAT_AS_OWNER === 'true') return true // set only by `npm run dev:api`
  const token = request.headers.get('Cf-Access-Jwt-Assertion')
  if (!token || !env.OWNER_EMAIL || !env.ACCESS_AUD) return false
  try {
    const { payload } = await jwtVerify(token, keys, { issuer: TEAM_DOMAIN, audience: env.ACCESS_AUD })
    return typeof payload.email === 'string' &&
      payload.email.toLowerCase() === env.OWNER_EMAIL.toLowerCase()
  } catch {
    return false
  }
}
```

- [ ] **Step 5:** `Env` in `index.ts` gains `OWNER_EMAIL?`, `ACCESS_AUD?`, `DEV_TREAT_AS_OWNER?`; add `GET /api/me`. `dev:api` becomes `mkdir -p dist && wrangler dev --env-file .dev.vars.local --var DEV_TREAT_AS_OWNER:true`. Check: `curl localhost:8787/api/me` → `{"canUseFamilyKey":true}` under `dev:api`; under plain `wrangler dev` (no `--var`) → `false`.
- [ ] **Step 6: Break on purpose:** make the email compare case-sensitive (owner test fails); drop the audience option (wrong-audience test fails); put both back. `npm test`, typecheck. **Commit.**

---

### Task 3: The connectors and friendly errors

**Files:** create `src/worker/ai/errors.ts`, `src/worker/ai/claude.ts`, `src/worker/ai/chatStyle.ts`, `src/worker/ai/chatStyle.test.ts`; modify `src/worker/plan.ts` (keep `STANDING_RULES` exported and `buildTripMessage`; move the SDK call into `ai/claude.ts`).

**Produces:**

```ts
// errors.ts
export type PlanFailure = 'key-rejected' | 'no-credit' | 'model-not-found' | 'bad-shape' | 'other'
export class PlanError extends Error { constructor(public category: PlanFailure) { super(category) } }
export const PLAN_MESSAGES: Record<PlanFailure, string>   // the spec's Errors table, word for word
export function categoryFromStatus(status: number): PlanFailure  // 401/403 key-rejected, 402/429 no-credit, 404 model-not-found, else other

// claude.ts
export async function planWithClaude(model: string, apiKey: string, system: string, user: string): Promise<Itinerary>

// chatStyle.ts
export async function planWithChatStyle(
  url: string, model: string, apiKey: string, system: string, user: string,
  fetchFn: typeof fetch = fetch,
): Promise<Itinerary>
```

The error message of every `PlanError` is only its category word, so it can never contain a key.

- [ ] **Step 1: Failing tests** (`chatStyle.test.ts`), using a fake `fetchFn` that records the request and returns a prepared `Response`:
  - **Good reply:** content is `JSON.stringify(validItinerary)` → returns the itinerary. The request went to the given URL with `Authorization: Bearer <key>`, `model`, a system and a user message, and `response_format.type === 'json_schema'` with `strict: true` and the schema's `additionalProperties === false`.
  - **Not JSON:** content `'Here is your plan!'` → throws `PlanError('bad-shape')`.
  - **Wrong shape:** valid JSON missing `days` → `PlanError('bad-shape')`.
  - **Statuses:** 401 and 403 → `key-rejected`; 402 and 429 → `no-credit`; 404 → `model-not-found`; 500 → `other`; `fetchFn` rejecting → `other`.
  - **No key leak:** for every failure above, `String(error)` and `error.message` don't contain the key, and a `vi.spyOn(console, 'error')` / `console.log` spy saw nothing containing it. The fake 401 body itself contains the key, to prove it isn't copied.
- [ ] **Step 2: Watch them fail.**
- [ ] **Step 3: The code.** `chatStyle.ts` builds the schema once:

```ts
const { $schema: _ignored, ...ITINERARY_JSON_SCHEMA } = z.toJSONSchema(ItinerarySchema) as Record<string, unknown>
```

Then `fetchFn(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }, body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], response_format: { type: 'json_schema', json_schema: { name: 'itinerary', strict: true, schema: ITINERARY_JSON_SCHEMA } } }) })`, wrapped in `try`/`catch` (a network failure becomes `PlanError('other')`). A non-OK status becomes `PlanError(categoryFromStatus(status))` without reading the body. Otherwise `choices[0].message.content` → `JSON.parse` (failure → `bad-shape`) → `ItinerarySchema.safeParse` (failure → `bad-shape`).

`claude.ts` keeps today's SDK call with `model` passed in. It maps `Anthropic.APIError` status through `categoryFromStatus`; refusal, cut-off and null parse become `PlanError('bad-shape')`, or `other` for a refusal.
- [ ] **Step 4: Pass; break on purpose:** copy the provider's body into the error message (the leak test fails); put it back. `npm test`, typecheck. **Commit.**

---

### Task 4: The plan route's three decisions

**Files:** create `src/worker/planRoute.ts`, `src/worker/planRoute.test.ts`; modify `src/worker/index.ts`.

**Produces:**

```ts
export interface Planners {
  claude: (model: string, apiKey: string, system: string, user: string) => Promise<Itinerary>
  chatStyle: (url: string, model: string, apiKey: string, system: string, user: string) => Promise<Itinerary>
  log: (line: string) => void
}
// Returns the status and JSON body; index.ts turns it into a Response.
export async function handlePlan(
  body: unknown, profiles: Profile[], owner: boolean, familyKey: string, planners: Planners,
): Promise<{ status: number; body: unknown }>
```

Behaviour: validate the trip exactly as today (same 400 errors). Then:
1. `body.ai` present → `validateAiChoice`; invalid → `400 { errors }`. Valid → Claude via `planners.claude(model, key, …)`, otherwise `planners.chatStyle(PROVIDER_INFO[p].chatUrl, model, key, …)`.
2. No `ai`, `owner` → `planners.claude(PROVIDER_INFO.claude.defaultModel, familyKey, …)`.
3. No `ai`, not the owner → `400 { errors: { ai: 'Add your AI to start planning.' } }`. No planner called.

Success → `200 { itinerary }`. `PlanError` → `502 { error: PLAN_MESSAGES[category] }` and `log('Plan failed: <provider> <category>')`. Anything else → `502` with the `other` message and `log('Plan failed: <provider> other')`.

- [ ] **Step 1: Failing tests** with fake planners that record calls:
  - their `openai` choice → `chatStyle` called with the OpenAI URL, their model and key; `claude` not called
  - their `claude` choice → `claude` called with *their* key, not the family key
  - owner, no `ai` → `claude` called with the family key and `claude-opus-5-5`
  - not owner, no `ai` → 400 with the exact message; no planner called
  - invalid `ai` → 400 with field errors; no planner called
  - invalid trip → today's 400; no planner called
  - planner throws `PlanError('key-rejected')` → 502 with the exact message; the log line is `Plan failed: openai key-rejected`
  - planner throws `new Error(key)` → 502 with the `other` message; neither the body nor the log contains the key
- [ ] **Step 2: Watch them fail.** **Step 3: The code.** **Step 4:** `index.ts` calls `handlePlan(await readJson(request), profiles, await isOwner(request, env, accessKeys), env.ANTHROPIC_API_KEY, { claude: planWithClaude, chatStyle: planWithChatStyle, log: console.error })`.
- [ ] **Step 5: Check with curl** under `dev:api`: owner with no `ai` → a real Claude plan (costs one call); a fake `openai` key → 502 "That AI key didn't work. Check it under Change."; under plain `wrangler dev`, no `ai` → 400 "Add your AI…". The Worker's log shows only category lines. **Commit.**

---

### Task 5: The "Your AI" note on the Plan screen

**Files:** create `src/client/aiSettings.ts`, `src/client/components/plan/YourAi.tsx`; modify `src/client/api.ts`, `PlanPage.tsx`, `Plan.module.css`.

**Produces:**

```ts
// aiSettings.ts
export function loadAi(): AiChoice | null       // bad or missing data → null
export function saveAi(choice: AiChoice): void
export function forgetAi(): void

// api.ts
export async function getMe(): Promise<{ canUseFamilyKey: boolean }>   // failure → { canUseFamilyKey: false }
requestPlan(trip, ai: AiChoice | null)                                  // adds `ai` only when not null

// YourAi.tsx
export function YourAi(props: { canUseFamilyKey: boolean; ai: AiChoice | null;
  onChange: (ai: AiChoice | null) => void; announce: (m: string) => void })
```

**Requirements** (from the spec):
- The three note states and their exact words. Provider names come from `PROVIDER_INFO`.
- **Change / Add your AI** opens the form in place: a native `<select>` (Claude, ChatGPT, Gemini, OpenRouter); **Model** pre-filled with the provider's default, replaced on provider change unless the person has edited it; **API key** `type="password"`, `autocomplete="off"`, `spellCheck={false}`, with a **Show / Hide** button (`aria-pressed`, `aria-controls`); the line "Your key stays in this browser on this device. The app never stores it."; **Save in this browser**, **Cancel**, and **Forget my AI** when something is saved.
- Page-side checks use the same rules as `validateAiChoice`; errors sit beside fields, focus on the first.
- Save → `saveAi`, announce "Saved your AI.", close, focus **Change**. Forget → `forgetAi`, announce "Forgot your AI.", close, focus **Change** or **Add your AI**. Cancel → close, focus the button that opened it.
- `PlanPage` loads `getMe()` once and `loadAi()` on mount, and passes `ai` to `requestPlan`. An `errors.ai` answer shows "Add your AI to start planning." beside the note and focuses **Add your AI**.
- The key is never rendered except inside the password box. Nothing logs it.
- Every new colour pair measured.

- [ ] **Step 1:** `aiSettings.ts` and the api changes. **Step 2:** `YourAi` and its place on `PlanPage`.
- [ ] **Step 3: Check in a real browser** (servers with `dev:api`): owner state; save a fake ChatGPT key → "Planning with: ChatGPT · gpt-6.3-astra"; reload (it persists); changing the provider fills the default model; Show / Hide; errors; Forget returns to the owner state; simulate a non-owner with plain `wrangler dev` → "Add your AI…" and pressing Plan my trip focuses the button; a fake key gives the friendly error; keyboard only; phone width; `localStorage` holds exactly `{ provider, model, apiKey }` under `family-travel-planner.ai`. **Commit.**

---

### Task 6: Final checks and going live (with Serina's approval)

- [ ] **Step 1:** Full checklist on `npm run preview`, plus one real plan with the family key.
- [ ] **Step 2:** README: the four providers, where keys live, the owner fallback, `dev:api`'s variable, and the two secrets.
- [ ] **Step 3:** With approval: Serina finds the Access application's **AUD tag** (Access → Applications → family-travel-planner → overview). Then `npx wrangler secret put OWNER_EMAIL` and `npx wrangler secret put ACCESS_AUD`, each typed at a hidden prompt. Then merge `bring-your-own-ai` into `main`, `npm run deploy`, push.
- [ ] **Step 4:** The lock still redirects strangers. Serina signs in and the note says "Planning with: the family Claude key" (that proves the token check works live, through the static-assets router). Gavin signs in and sees "Add your AI to start planning."
