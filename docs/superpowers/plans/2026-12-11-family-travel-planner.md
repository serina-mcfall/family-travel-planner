# Family Travel Planner Implementation Plan

> **How this plan is used:** I (Serina) type the application code myself. Each task gives the files, the exact names and types, the test cases and hints. It does **not** give finished implementations, because working those out is the point. Setup commands and config files are given in full, since those are tooling, not my code. Claude mentors me through each task in chat and reviews my work; it does not write code into these files unless I explicitly ask. Steps use checkboxes (`- [ ]`) to track progress.

**Goal:** A private web page where my family and friends describe a trip and Claude writes a day-by-day itinerary that fits everyone, with estimated costs.

**Architecture:** One Cloudflare Worker serves a plain HTML/CSS/TS page and three `/api/*` routes. Family profiles live in one KV key. The Worker calls Claude with a Zod schema so the itinerary comes back as structured JSON, and the page adds up the costs. Cloudflare Access sits in front of everything.

**Tech stack:** TypeScript, Cloudflare Workers (static assets + KV), Wrangler, `@anthropic-ai/sdk`, Zod, esbuild (to bundle the page script), Vitest.

**Spec:** [`docs/superpowers/specs/2026-12-11-family-travel-planner-design.md`](../specs/2026-12-11-family-travel-planner-design.md)

## Global constraints

- Model: `claude-opus-5-5`.
- Currency: NZD only. `estimatedCost` is always for the **whole group**.
- Trip length: at most **14 days**, counting both the start and end day.
- KV: binding `FAMILY`, one key `"profiles"`, holding a JSON array of `Profile`.
- The Claude key lives only in `.dev.vars.local` (local, created by me with the hidden-paste command, never by Claude) and as a Worker secret (live). Never in the page, a commit or a log.
- **Never put profile text or Claude's text into the page with `innerHTML`.** Use `textContent` and `createElement`. Both can contain characters that would otherwise become HTML.
- Dates are `YYYY-MM-DD` strings. Date maths uses UTC (`Date.UTC`), because local time in New Zealand would shift days.
- Accessibility items in the spec are requirements, not polish.
- `compatibility_date` is a past date (`2026-11-01`). Wrangler measures in UTC, so today's NZ date can count as "the future" and be rejected.
- British spelling in all copy.

## File structure

```
family-travel-planner/
├── wrangler.jsonc              Worker config: assets, KV binding
├── package.json                scripts + dependencies
├── tsconfig.json               TypeScript settings
├── public/                     served as-is by Cloudflare
│   ├── index.html              both screens
│   ├── styles.css
│   └── app.js                  BUILT from src/client (git-ignored)
└── src/
    ├── shared/                 used by both Worker and page
    │   ├── types.ts            Profile, TripRequest, ValidationResult
    │   ├── itinerary.ts        Zod schema + Itinerary type
    │   ├── costs.ts            sumCosts
    │   └── costs.test.ts
    ├── worker/                 runs on Cloudflare
    │   ├── index.ts            routes requests
    │   ├── validate.ts         validateTripRequest, validateProfiles
    │   ├── validate.test.ts
    │   ├── ages.ts             ageInTripYear
    │   ├── ages.test.ts
    │   ├── profiles.ts         read/write KV
    │   └── plan.ts             builds the prompt, calls Claude
    └── client/                 runs in the browser
        ├── tsconfig.json       browser TypeScript settings
        ├── main.ts             starts the page, switches screens
        ├── api.ts              fetch helpers for the three routes
        ├── family.ts           Family screen
        └── plan.ts             Plan a trip screen
```

**Why split this way:** each file does one job. The three files with tests are **pure functions**: data in, data out, no KV, no network and no page. That's why they're easy to test.

---

### Task 1: Project setup

**Goal:** an empty Worker that runs locally, serves a page and answers `GET /api/health`.

**Files:**
- Create: `package.json`, `tsconfig.json`, `src/client/tsconfig.json`, `wrangler.jsonc`, `public/index.html`, `src/worker/index.ts`, `src/client/main.ts`
- Modify: `.gitignore` (add `public/app.js`)

- [ ] **Step 1: Initialise the package and install tools**

```bash
npm init -y
```

```bash
npm install @anthropic-ai/sdk zod
```

```bash
npm install --save-dev wrangler typescript esbuild vitest @cloudflare/workers-types
```

- [ ] **Step 2: Create the KV namespace**

```bash
npx wrangler login
```

```bash
npx wrangler kv namespace create FAMILY
```

Copy the `id` it prints. You'll need it in Step 3. A KV id isn't a secret, so it's fine to commit.

- [ ] **Step 3: Create `wrangler.jsonc`**

```jsonc
{
  "$schema": "./node_modules/wrangler/config-schema.json",
  "name": "family-travel-planner",
  "main": "src/worker/index.ts",
  "compatibility_date": "2026-11-01",
  "compatibility_flags": ["nodejs_compat"],
  "assets": {
    "directory": "./public",
    "run_worker_first": ["/api/*"]
  },
  "kv_namespaces": [
    { "binding": "FAMILY", "id": "PASTE-THE-ID-FROM-STEP-2" }
  ]
}
```

What each part does:
- `assets`: Cloudflare serves files in `public/` directly.
- `run_worker_first`: only `/api/...` requests reach your code.
- `kv_namespaces`: makes the store available in code as `env.FAMILY`.
- `nodejs_compat`: a safe default when using npm packages such as the Claude SDK.

- [ ] **Step 4: Create two TypeScript configs**

The Worker and the browser have different built-in globals. Cloudflare's types and the browser's `dom` types clash if you load them together, so each side gets its own config.

`tsconfig.json` (Worker + shared):

```json
{
  "compilerOptions": {
    "target": "es2022",
    "module": "es2022",
    "moduleResolution": "bundler",
    "lib": ["es2022"],
    "types": ["@cloudflare/workers-types"],
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true
  },
  "include": ["src/worker", "src/shared"]
}
```

`src/client/tsconfig.json` (browser):

```json
{
  "extends": "../../tsconfig.json",
  "compilerOptions": {
    "lib": ["es2022", "dom", "dom.iterable"],
    "types": []
  },
  "include": [".", "../shared"]
}
```

- [ ] **Step 5: Add scripts to `package.json`**

Replace the `"scripts"` block with:

```json
"scripts": {
  "build:client": "esbuild src/client/main.ts --bundle --format=esm --outfile=public/app.js",
  "dev": "npm run build:client && wrangler dev",
  "deploy": "npm run build:client && wrangler deploy",
  "test": "vitest run",
  "typecheck": "tsc && tsc -p src/client"
}
```

**Why esbuild?** Browsers can't run `.ts` files. esbuild turns `src/client/*.ts` into one `public/app.js`, which the page loads.

- [ ] **Step 6: Ignore the built file**

Add `public/app.js` to `.gitignore`. It's generated, so it shouldn't be committed.

- [ ] **Step 7: Write a minimal page and Worker (you type these)**

- `public/index.html`: a basic HTML page with `lang="en-NZ"`, a `<title>`, a `<h1>Family Travel Planner</h1>`, and `<script type="module" src="/app.js"></script>`.
- `src/client/main.ts`: one line that logs "page loaded", just to prove the build works.
- `src/worker/index.ts`: export a default object with a `fetch(request, env)` method. If the path is `/api/health`, return JSON `{ "ok": true }`. For any other `/api/` path, return JSON `{ "error": "Not found" }` with status 404.

Shape hint for the Worker:

```
interface Env { FAMILY: KVNamespace; ANTHROPIC_API_KEY: string }

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    → make a URL from request.url
    → look at url.pathname and request.method
    → return Response.json(...)
  }
}
```

- [ ] **Step 8: Run it**

```bash
npm run dev
```

Expected: open the local URL Wrangler prints. You see the heading, and the browser console says "page loaded". Then visit `/api/health` and you see `{"ok":true}`.

- [ ] **Step 9: Commit**

```bash
git add package.json package-lock.json tsconfig.json src/client/tsconfig.json wrangler.jsonc .gitignore public/index.html src/worker/index.ts src/client/main.ts
```

```bash
git commit -m "Set up Worker, page build and KV binding"
```

---

### Task 2: Shared types and itinerary schema

**Goal:** one source of truth for every data shape.

**Files:**
- Create: `src/shared/types.ts`, `src/shared/itinerary.ts`

**Produces (later tasks rely on these exact names):**

```
// types.ts
type BudgetLevel = "budget" | "mid" | "splurge"

interface Profile {
  id: string; name: string; birthYear: number
  dietary?: string; access?: string; interests?: string
}

interface TripRequest {
  destination: string; startDate: string; endDate: string
  travellerIds: string[]; budgetLevel: BudgetLevel; notes?: string
}

type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: Record<string, string> }   // key = field name

// itinerary.ts
const ItinerarySchema   // a Zod object matching the spec's Itinerary shape
type Itinerary = z.infer<typeof ItinerarySchema>
type Day = Itinerary["days"][number]
type Activity = Day["activities"][number]
```

- [ ] **Step 1: Type `types.ts`** using the shapes above.

- [ ] **Step 2: Type `itinerary.ts`.** Build `ItinerarySchema` with `z.object`, `z.array`, `z.string` and `z.number`, matching the spec field for field: `title`, `summary`, `days[]` (`date`, `theme`, `activities[]` of `time`, `title`, `description`, `familyNotes`, `estimatedCost`) and `tips[]`.

  Add `.describe("...")` to `estimatedCost` saying *"NZD, total for the whole group, not per person"*. Claude reads descriptions inside the schema.

  **New idea, compared to TS:** a TypeScript `interface` disappears when the code runs. A Zod schema is a real object that still exists at runtime, so it can check data and be sent to Claude. `z.infer` then gives you the matching TypeScript type for free, so you never write the shape twice.

- [ ] **Step 3: Check it compiles**

```bash
npm run typecheck
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/shared/types.ts src/shared/itinerary.ts
```

```bash
git commit -m "Add shared data types and itinerary schema"
```

---

### Task 3: `sumCosts` (test first)

**Files:**
- Create: `src/shared/costs.ts`
- Test: `src/shared/costs.test.ts`

**Interfaces:**
- Consumes: `Itinerary` from `src/shared/itinerary.ts`
- Produces: `sumCosts(itinerary: Itinerary): { dayTotals: number[]; tripTotal: number }`

**Test cases to write:**

| Case | Input | Expected |
|---|---|---|
| Two days with costs | Day 1 costs 20 and 30. Day 2 costs 0 and 15. | `dayTotals: [50, 15]`, `tripTotal: 65` |
| A day with no activities | Day 1 costs 10. Day 2 has `activities: []`. | `dayTotals: [10, 0]`, `tripTotal: 10` |
| No days | `days: []` | `dayTotals: []`, `tripTotal: 0` |

Test file shape (this is the pattern; the cases are yours to type):

```
import { describe, it, expect } from "vitest"
import { sumCosts } from "./costs"

describe("sumCosts", () => {
  it("adds each day and the whole trip", () => {
    → build a small itinerary object
    → expect(sumCosts(it)).toEqual({ dayTotals: [...], tripTotal: ... })
  })
})
```

**Hint:** you only need the parts of an `Itinerary` that `sumCosts` reads, but TypeScript wants the whole shape. A small helper inside the test file that builds an activity with a given cost keeps each test short.

- [ ] **Step 1:** Write the three tests.
- [ ] **Step 2:** Run `npm test`. Expected: **FAIL**, because `sumCosts` doesn't exist yet.
- [ ] **Step 3:** Write `sumCosts`. Hint: `.map` over the days, `.reduce` over each day's activities.
- [ ] **Step 4:** Run `npm test`. Expected: **PASS**.
- [ ] **Step 5:** Break it on purpose (for example, start the reduce at `1`) and watch a test go red. Then put it back.
- [ ] **Step 6: Commit**

```bash
git add src/shared/costs.ts src/shared/costs.test.ts
```

```bash
git commit -m "Add sumCosts with tests"
```

---

### Task 4: `ageInTripYear` (test first)

**Files:**
- Create: `src/worker/ages.ts`
- Test: `src/worker/ages.test.ts`

**Produces:** `ageInTripYear(birthYear: number, startDate: string): number`

The rule from the spec: **the year of `startDate` minus `birthYear`**.

| Case | Input | Expected |
|---|---|---|
| Ordinary trip | `(2014, "2027-01-04")` | `13` |
| Trip from December into January | `(2014, "2026-12-30")` | `12`, because the start year is used |
| Born in the trip year | `(2027, "2027-03-01")` | `0` |

- [ ] **Step 1:** Write the tests.
- [ ] **Step 2:** Run `npm test`. Expected: **FAIL**.
- [ ] **Step 3:** Implement it. Hint: the year is the first four characters of the date string.
- [ ] **Step 4:** Run `npm test`. Expected: **PASS**.
- [ ] **Step 5: Commit**

```bash
git add src/worker/ages.ts src/worker/ages.test.ts
```

```bash
git commit -m "Add ageInTripYear with tests"
```

---

### Task 5: Request validation (test first)

**Files:**
- Create: `src/worker/validate.ts`
- Test: `src/worker/validate.test.ts`

**Interfaces:**
- Consumes: `TripRequest`, `Profile`, `ValidationResult` from `src/shared/types.ts`
- Produces:
  - `validateTripRequest(input: unknown, knownIds: string[]): ValidationResult<TripRequest>`
  - `validateProfiles(input: unknown): ValidationResult<Profile[]>`

**Why `unknown`?** Data arriving over the network could be anything. `unknown` forces you to check it before using it. That's "validate at the boundary" in TypeScript form.

**Error keys** must match the form field names, so the page can show each message beside its field: `destination`, `startDate`, `endDate`, `travellerIds`, `budgetLevel`. For profiles, use the single key `profiles`.

#### `validateTripRequest` cases

Use a valid base request in each test and change one thing. `knownIds` is `["p_a", "p_b"]`.

| Case | Change | Expected |
|---|---|---|
| Valid | none | `ok: true`, and `value` equals the input |
| Blank destination | `destination: "   "` | error on `destination` |
| Bad date format | `startDate: "04/01/2027"` | error on `startDate` |
| Impossible date | `startDate: "2027-02-30"` | error on `startDate` |
| End before start | start `2027-01-08`, end `2027-01-04` | error on `endDate` |
| Same-day trip | start and end both `2027-01-04` | `ok: true` |
| Exactly 14 days | `2027-01-01` to `2027-01-14` | `ok: true` |
| 15 days | `2027-01-01` to `2027-01-15` | error on `endDate` |
| No travellers | `travellerIds: []` | error on `travellerIds` |
| Unknown traveller | `travellerIds: ["p_a", "p_zzz"]` | error on `travellerIds` |
| Bad budget | `budgetLevel: "luxury"` | error on `budgetLevel` |
| Not an object | input is `null` | `ok: false` (any key) |

**Hints:**
- Collect errors into an object and return them all at once, so the person can fix everything in one go.
- An "impossible date" check: build the date with `Date.UTC(year, month - 1, day)`, then check the day and month you get back are the ones you put in. February 30 rolls over to March.
- Day count: (end − start) in milliseconds ÷ 86,400,000, **+ 1**, because both days count.

#### `validateProfiles` cases

| Case | Input | Expected |
|---|---|---|
| Valid list | two profiles with `id`, `name`, `birthYear` | `ok: true` |
| Empty list | `[]` | `ok: true` (deleting everyone is allowed) |
| Not an array | `{}` | error on `profiles` |
| Blank name | `name: ""` | error on `profiles` |
| Bad birth year | `birthYear: "1990"` (a string) | error on `profiles` |
| Duplicate ids | two profiles with id `p_a` | error on `profiles` |

**Why validate profiles when the spec doesn't list it:** `PUT` replaces the whole family list. A broken request could wipe everyone's details, so this guard protects real data.

- [ ] **Step 1:** Write the `validateTripRequest` tests.
- [ ] **Step 2:** Run `npm test`. Expected: **FAIL**.
- [ ] **Step 3:** Implement `validateTripRequest`.
- [ ] **Step 4:** Run `npm test`. Expected: **PASS**.
- [ ] **Step 5:** Write the `validateProfiles` tests and run them. Expected: **FAIL**.
- [ ] **Step 6:** Implement `validateProfiles` and run the tests. Expected: **PASS**.
- [ ] **Step 7:** Break the 14-day rule on purpose (`<` instead of `<=`) and confirm the "exactly 14 days" test fails. Then put it back.
- [ ] **Step 8: Commit**

```bash
git add src/worker/validate.ts src/worker/validate.test.ts
```

```bash
git commit -m "Add trip and profile validation with tests"
```

---

### Task 6: Profiles API

**Files:**
- Create: `src/worker/profiles.ts`
- Modify: `src/worker/index.ts`

**Interfaces:**
- Consumes: `validateProfiles`, `Profile`
- Produces:
  - `readProfiles(kv: KVNamespace): Promise<Profile[]>` returns `[]` when nothing is saved yet
  - `writeProfiles(kv: KVNamespace, profiles: Profile[]): Promise<void>`
  - Routes:
    - `GET /api/profiles` → `200 { profiles: Profile[] }`
    - `PUT /api/profiles` with body `{ profiles: [...] }` → `200 { profiles }`, or `400 { errors }`

**Hints:**
- `await kv.get("profiles", "json")` gives back the parsed value, or `null` if the key is empty.
- `await kv.put("profiles", JSON.stringify(profiles))`.
- A body that isn't valid JSON makes `await request.json()` throw. Catch that and return a 400.

- [ ] **Step 1:** Write `profiles.ts`.
- [ ] **Step 2:** Add the two routes in `index.ts`.
- [ ] **Step 3:** Run `npm run dev`, then try the routes from a second terminal:

```bash
curl -s http://localhost:8787/api/profiles
```

Expected: `{"profiles":[]}`

```bash
curl -s -X PUT http://localhost:8787/api/profiles -H "Content-Type: application/json" -d '{"profiles":[{"id":"p_a","name":"Test","birthYear":1990}]}'
```

Expected: the same list echoed back. Then run the `GET` again, and it's still there.

```bash
curl -s -X PUT http://localhost:8787/api/profiles -H "Content-Type: application/json" -d '{"profiles":"oops"}'
```

Expected: a 400 with an `errors.profiles` message, and a `GET` still shows the earlier list.

*(Local dev uses a local copy of KV, so this doesn't touch the live store.)*

- [ ] **Step 4:** `npm run typecheck`. Expected: no errors.
- [ ] **Step 5: Commit**

```bash
git add src/worker/profiles.ts src/worker/index.ts
```

```bash
git commit -m "Add profiles API backed by KV"
```

---

### Task 7: Plan API (the Claude call)

**Files:**
- Create: `src/worker/plan.ts`
- Modify: `src/worker/index.ts`

**Interfaces:**
- Consumes: `validateTripRequest`, `readProfiles`, `ageInTripYear`, `ItinerarySchema`, `Itinerary`, `TripRequest`, `Profile`
- Produces:
  - `buildTripMessage(trip: TripRequest, travellers: Profile[]): string`
  - `generateItinerary(apiKey: string, trip: TripRequest, travellers: Profile[]): Promise<Itinerary>` throws on any failure
  - Route `POST /api/plan`:
    - `200 { itinerary }`
    - `400 { errors }` when validation fails
    - `502 { error: "Couldn't create a plan this time, please try again." }` when Claude fails

**The standing rules** become the `system` prompt. Copy this text as written; it's prose, not code:

> You plan family holidays in New Zealand dollars. Write a realistic day-by-day itinerary for the travellers described.
> Every `estimatedCost` is the total for the whole group, never per person. Use 0 for free activities.
> Respect every dietary and access note for every traveller, and say in `familyNotes` how each activity suits them.
> Pace each day for the youngest and the oldest traveller. Leave time for meals and rest.
> Match the budget level: "budget" favours free and low-cost options, "mid" is a typical family holiday, "splurge" allows special experiences.

**`buildTripMessage`** turns the trip into plain text for the user message. For example:

```
Destination: Rotorua
Dates: 2027-01-04 to 2027-01-08
Budget level: mid
Notes: we'll have a car

Travellers:
- Grandma Jo, about 74. Dietary: gluten-free. Access: can't manage long walks. Interests: gardens.
- Mia, about 12. Interests: swimming, animals.
```

Leave out any label whose field is empty.

**The Claude call.** The pattern comes from the official SDK docs:

```
import Anthropic from "@anthropic-ai/sdk"
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod"

const client = new Anthropic({ apiKey })
const response = await client.messages.parse({
  model: "claude-opus-5-5",
  max_tokens: 16000,
  system: STANDING_RULES,
  messages: [{ role: "user", content: buildTripMessage(trip, travellers) }],
  output_config: { format: zodOutputFormat(ItinerarySchema) },
})
```

**Then check, in this order** (spec step 7):
1. `response.stop_reason === "refusal"`: throw.
2. `response.stop_reason === "max_tokens"`: throw, because the answer was cut off.
3. `response.parsed_output` is `null`: throw.
4. Otherwise return `response.parsed_output`.

**In the route:** wrap the call in `try/catch`. In the `catch`, `console.error` a short description, but **never** the API key or the whole request. Then return the friendly 502.

**New idea:** `messages.parse` is like `JSON.parse` with a bouncer. It sends your schema to Claude, then checks the answer matches before handing it to you.

- [ ] **Step 1:** Write `buildTripMessage`, and check its output by logging it once.
- [ ] **Step 2:** Write `generateItinerary` with the four checks.
- [ ] **Step 3:** Add the route. Validate the body against `readProfiles` ids, pick the travellers, and call `generateItinerary(env.ANTHROPIC_API_KEY, ...)`.
- [ ] **Step 4:** Make sure your real key is in `.dev.vars.local`, then run `npm run dev`.
- [ ] **Step 5:** Add a profile with the Task 6 `PUT`, then:

```bash
curl -s -X POST http://localhost:8787/api/plan -H "Content-Type: application/json" -d '{"destination":"Rotorua","startDate":"2027-01-04","endDate":"2027-01-05","travellerIds":["p_a"],"budgetLevel":"mid"}'
```

Expected: after 20–40 seconds, an `itinerary` with 2 days. This costs a few cents.

- [ ] **Step 6:** Send the same request with `"travellerIds":[]`. Expected: an instant 400, with no Claude call made.
- [ ] **Step 7:** Run `npx wrangler dev --env-file` with a scratch file holding a wrong key. Expected: the friendly 502, and the terminal log doesn't show the key.
- [ ] **Step 8:** `npm run typecheck` and `npm test`. Expected: both clean.
- [ ] **Step 9: Commit**

```bash
git add src/worker/plan.ts src/worker/index.ts
```

```bash
git commit -m "Add plan API that calls Claude with structured output"
```

---

### Task 8: Page shell, navigation and styles

**Files:**
- Modify: `public/index.html`, `src/client/main.ts`
- Create: `public/styles.css`, `src/client/api.ts`

**Interfaces:**
- Produces (`api.ts`):
  - `getProfiles(): Promise<Profile[]>`
  - `saveProfiles(profiles: Profile[]): Promise<{ ok: true; profiles: Profile[] } | { ok: false; errors: Record<string, string> }>`
  - `requestPlan(trip: TripRequest): Promise<{ ok: true; itinerary: Itinerary } | { ok: false; errors?: Record<string, string>; message?: string }>`
- Produces (`index.html`): elements with these ids, which later tasks use:
  - `#family`, `#plan`: the two `<section>`s
  - `#family-heading`, `#plan-heading`: their `<h2>`s, with `tabindex="-1"` so code can move focus to them
  - `#status`: an empty `<div aria-live="polite">` for announcements

**Requirements:**
- A `<nav>` with two plain links, `href="#family"` and `href="#plan"`. No tab widget.
- `main.ts` shows the section that matches `location.hash` and hides the other, using the `hidden` attribute. It runs on load and on the `hashchange` event. Default to `#plan`.
- When the screen changes, move focus to that section's heading.
- In `styles.css`: a visible `:focus-visible` outline on every control, readable contrast, and a `@media (prefers-reduced-motion: reduce)` block that turns off transitions.

**Hints:**
- `import type { Profile } from "../shared/types"`. The word `type` means the import disappears from the built file, so Zod never ends up in the browser bundle.
- A 400 from the API is an expected answer, not a crash. Return it as `{ ok: false, errors }` rather than throwing.

- [ ] **Step 1:** Write the HTML structure and the CSS.
- [ ] **Step 2:** Write `api.ts`.
- [ ] **Step 3:** Write the screen switching in `main.ts`.
- [ ] **Step 4:** Run `npm run dev`. Click both links, then do it again using only Tab and Enter. Check that focus lands on each heading and the outline is visible.
- [ ] **Step 5: Commit**

```bash
git add public/index.html public/styles.css src/client/main.ts src/client/api.ts
```

```bash
git commit -m "Add page shell, navigation and API helpers"
```

---

### Task 9: Family screen

**Files:**
- Create: `src/client/family.ts`
- Modify: `public/index.html`, `src/client/main.ts` (to start the screen)

**Interfaces:**
- Consumes: `getProfiles`, `saveProfiles`, `Profile`
- Produces: `initFamily(): Promise<void>`

**Requirements:**
- A list of profiles. Each item shows the name and birth year, with **Edit** and **Delete** buttons. Each button's accessible name includes the person's name, for example a visually hidden "Grandma Jo".
- One form for adding and editing, with labelled fields: name, birth year, dietary, access, interests. The submit button reads **Add person** or **Save changes**.
- New ids: `"p_" + crypto.randomUUID().slice(0, 8)`.
- On save, send the **whole list** with `saveProfiles`. Errors show beside the form, linked with `aria-describedby` and marked `aria-invalid`. Afterwards, announce "Saved" in `#status`.
- **Delete** opens a native `<dialog>` with `showModal()`, asking *"Delete {name}? This can't be undone."*, with **Delete** and **Cancel** buttons.
  - Cancel: focus goes back to that person's Delete button.
  - Confirm: save the list, then move focus to `#family-heading`.
- Build every list item with `createElement` and `textContent`. **No `innerHTML`.**

- [ ] **Step 1:** Add the form, list container and dialog markup to `index.html`.
- [ ] **Step 2:** Write the rendering and the add/edit flow.
- [ ] **Step 3:** Write the delete flow.
- [ ] **Step 4:** Manual check: add two people, edit one, delete one. Reload, and the changes are still there. Repeat with the keyboard only. Press Escape in the dialog and check where focus goes.
- [ ] **Step 5:** Try a name like `<b>Bob</b>`. It should show literally, not in bold.
- [ ] **Step 6: Commit**

```bash
git add public/index.html src/client/family.ts src/client/main.ts
```

```bash
git commit -m "Add Family screen with accessible delete dialog"
```

---

### Task 10: Plan a trip screen

**Files:**
- Create: `src/client/plan.ts`
- Modify: `public/index.html`, `public/styles.css`, `src/client/main.ts`

**Interfaces:**
- Consumes: `getProfiles`, `requestPlan`, `sumCosts`, `Itinerary`, `TripRequest`
- Produces: `initPlan(): Promise<void>`

**Requirements:**
- **Form:** destination, start date, end date (`<input type="date">`), travellers (one checkbox per profile inside a `<fieldset>` with a `<legend>`), budget level (three radio buttons in a `<fieldset>`), and notes. Each field's `name` matches the `TripRequest` field, so server error keys line up.
- **No profiles yet:** instead of the form, show "Add your family first" with a link to `#family`.
- **On submit:**
  1. Clear old errors.
  2. Disable the button.
  3. Put "Planning your trip…" in `#status`.
  4. Call `requestPlan`.
- **Got errors back:** show each one beside its field (`aria-invalid`, `aria-describedby`), then move focus to the **first** invalid field.
- **Got a message back (502):** show it near the button.
- **Success:**
  - Render a heading with the itinerary title (`tabindex="-1"`, and move focus to it), then the summary.
  - Render one card per day: date, theme, and each activity's time, title, description, family notes and cost.
  - Show each day's total, and the trip total at the end, from `sumCosts`.
  - Add the note: *"Costs are a rough guide, check before booking."*
  - Then the tips.
- **Always,** once the request ends: re-enable the button.
- Format money with `new Intl.NumberFormat("en-NZ", { style: "currency", currency: "NZD" })`.
- Show free activities as "Free" in words, not just a colour.
- Every piece of Claude text goes in through `textContent`.

- [ ] **Step 1:** Add the form and results container to `index.html`.
- [ ] **Step 2:** Write the form handling and error display.
- [ ] **Step 3:** Write the itinerary rendering.
- [ ] **Step 4:** Manual check: plan a short real trip. Then submit with no travellers ticked, then with dates swapped. Check each message appears beside the right field and focus moves to it.
- [ ] **Step 5:** `npm run typecheck` and `npm test`. Expected: both clean.
- [ ] **Step 6: Commit**

```bash
git add public/index.html public/styles.css src/client/plan.ts src/client/main.ts
```

```bash
git commit -m "Add Plan a trip screen with itinerary cards and totals"
```

---

### Task 11: Go live behind Cloudflare Access

**Files:** none. This is all commands and the Cloudflare dashboard.

- [ ] **Step 1: Store the key on Cloudflare**

```bash
npx wrangler secret put ANTHROPIC_API_KEY
```

Paste the key at the prompt. It won't appear on screen, and it's never written to a file.

- [ ] **Step 2: Deploy**

```bash
npm run deploy
```

Note the `workers.dev` URL it prints.

- [ ] **Step 3: Lock it with Cloudflare Access.** Do this before sharing the URL with anyone.
  Follow **"Protect one Worker"** in Cloudflare's guide: <https://developers.cloudflare.com/workers/configuration/cloudflare-access/>. That covers both the live URL and preview URLs.
  - Policy: **Allow**, with **Emails** set to the family and friends list.
  - Login method: one-time PIN by email.

- [ ] **Step 4: Check the lock.** Open the URL in a private window. You should see the Cloudflare login page, not the app. Log in with an approved email and the app appears. Try an unapproved email, and it's refused.

- [ ] **Step 5:** Add your real family profiles on the live site. Live KV is separate from the local copy you tested with.

---

### Task 12: Final manual checklist (from the spec)

- [ ] Generate one real plan end to end on the live site.
- [ ] Tab through both screens with no mouse. Every control is reachable, and focus is always visible.
- [ ] One screen-reader pass (NVDA on Windows, or VoiceOver on a Mac or iPhone). The "Planning your trip…" announcement is heard, and focus lands on the itinerary title.
- [ ] Break each validation rule from the form and confirm its message appears beside the field.
- [ ] Turn on reduced motion in your operating system and confirm nothing animates.
- [ ] `npm test` and `npm run typecheck` are both clean.
- [ ] Write a `README.md` with what the app does and how to run it locally.

```bash
git add README.md
```

```bash
git commit -m "Add README for first version"
```
