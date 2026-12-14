# Savings Planner Implementation Plan

> **How this plan is used:** Claude builds each task and pauses for Serina's review before every commit, as in saved trips. Each task ends with a command or real-browser check. Steps use checkboxes (`- [ ]`).

**Goal:** A "Saving for this trip" note on each upcoming saved trip: three extra cost boxes, an Already saved box, a savings jar, and weekly, fortnightly and monthly amounts.

**Architecture:** Migration `0002` adds four whole-dollar columns to `trips`. A pure `savingsPlan` function does the maths and a pure `validateSavings` checks input; both are tested first. One new Worker route saves the amounts; `GET /api/trips/:id` returns them. The note and an SVG jar are new React components shown inside `TripView`.

**Spec:** [`docs/superpowers/specs/2026-12-14-savings-planner-design.md`](../specs/2026-12-14-savings-planner-design.md)

**Branch:** `savings-planner`. Nothing merges to `main` until Task 5.

## Global constraints

- Amounts are whole NZ dollars, 0 to 1,000,000.
- Periods round **down**, amounts round **up**, so savers never end short.
- Every SQL value goes through `.bind()`.
- The jar is decorative (`aria-hidden`); the words carry the meaning. It animates only under `prefers-reduced-motion: no-preference`.
- Everything from the earlier specs still applies: focus management, errors beside fields, measured colour pairs, no `dangerouslySetInnerHTML`.
- The key stays in `.dev.vars.local`; Claude never opens, creates or edits that file.
- Changes to an existing test file are declared to the guard hook before editing.
- The 46 existing tests keep passing at the end of every task.

## File structure

```
migrations/0002_add_savings.sql                  four new columns            (Task 1)
src/shared/types.ts                              + TripSavings on SavedTrip  (Task 1)
src/worker/trips.ts                              read savings; updateSavings (Tasks 1, 3)
src/shared/savings.ts + savings.test.ts          savingsPlan                 (Task 2)
src/worker/validate.ts + validate.test.ts        + validateSavings           (Task 2)
src/worker/index.ts                              + PUT /api/trips/:id/savings (Task 3)
src/client/api.ts                                + saveSavings               (Task 4)
src/client/components/trips/SavingsNote.tsx      the note                    (Task 4)
src/client/components/trips/Jar.tsx              the SVG jar                 (Task 4)
src/client/components/trips/TripView.tsx         shows the note              (Task 4)
src/client/components/trips/Trips.module.css     note and jar styles         (Task 4)
```

---

### Task 1: Migration, types and reading savings

**Files:** create `migrations/0002_add_savings.sql`; modify `src/shared/types.ts`, `src/worker/trips.ts`.

- [ ] **Step 1: The migration:**

```sql
-- Savings for each trip, in whole NZ dollars. Existing trips start at 0.
ALTER TABLE trips ADD COLUMN travel_cost        INTEGER NOT NULL DEFAULT 0;
ALTER TABLE trips ADD COLUMN accommodation_cost INTEGER NOT NULL DEFAULT 0;
ALTER TABLE trips ADD COLUMN spending_cost      INTEGER NOT NULL DEFAULT 0;
ALTER TABLE trips ADD COLUMN already_saved      INTEGER NOT NULL DEFAULT 0;
```

- [ ] **Step 2:** Apply it **locally only**: `npx wrangler d1 migrations apply DB --local`.
- [ ] **Step 3: Types:**

```ts
export interface TripSavings {
  travel: number
  accommodation: number
  spending: number
  saved: number
}
// SavedTrip gains:  savings: TripSavings
```

- [ ] **Step 4:** `trips.ts`: `TripRow` gains the four columns; `toSavedTrip` fills `savings`.
- [ ] **Step 5: Check:** the local table has the four columns with default 0; `GET /api/trips/:id` for a trip saved before the migration returns `savings` of all zeros; typecheck; 46 tests. **Commit.**

---

### Task 2: `savingsPlan` and `validateSavings`, test first

**Files:** create `src/shared/savings.ts`, `src/shared/savings.test.ts`; modify `src/worker/validate.ts`, `src/worker/validate.test.ts`.

**Produces:**

```ts
// savings.ts. `today` is passed in, so tests never depend on the real date.
export interface SavingsPlan {
  goal: number
  left: number
  percent: number
  done: boolean
  daysToGo: number
  perWeek: number | null        // null with fewer than 7 days to go
  perFortnight: number | null
  perMonth: number | null
}
export function savingsPlan(input: {
  tripTotal: number
  travel: number
  accommodation: number
  spending: number
  saved: number
  startDate: string
  today: string
}): SavingsPlan

// validate.ts
export function validateSavings(input: unknown): ValidationResult<TripSavings>
```

**`savingsPlan` cases** (base: trip total 605, travel 400, accommodation 520, spending 150, saved 450):

| Case | Change | Expected |
|---|---|---|
| The spec's example, 30 days to go | today `2026-12-05`, start `2027-01-04` | goal 1675, left 1225, percent 26, done false, daysToGo 30, $307 a week, $613 a fortnight, $1,225 a month |
| Goal rounds up | trip total 605.2 | goal 1676 |
| Saved more than the goal | saved 2000 | left 0, percent 100, done true |
| Nothing to pay for | all amounts 0 | goal 0, percent 100, done true |
| Exactly 14 days | today `2026-12-21` | 2 weeks → $613; 1 fortnight → $1,225; 1 month → $1,225 |
| Exactly 7 days | today `2026-12-28` | $1,225 for each of week, fortnight and month |
| 6 days | today `2026-12-29` | all three `null`, left 1225 |
| Trip starts today | today `2027-01-04` | daysToGo 0, all three `null` |

**`validateSavings` cases:**

| Case | Input | Expected |
|---|---|---|
| Valid | all four whole numbers | `ok: true`, the same values |
| Missing fields | `{ travel: 100 }` | `ok: true`, the others 0 |
| Negative | `travel: -5` | error on `travel` |
| Not whole | `accommodation: 12.5` | error on `accommodation` |
| Text | `spending: 'lots'` | error on `spending` |
| Over the limit | `saved: 1000001` | error on `saved` |
| Not an object | `null` | error on `form` |

- [ ] **Step 1:** `savingsPlan` tests; watch them fail.
- [ ] **Step 2:** Write `savingsPlan`, reusing the day maths from `timing.ts`; watch them pass.
- [ ] **Step 3:** Declare the change to `validate.test.ts`, then add the `validateSavings` tests; watch them fail.
- [ ] **Step 4:** Write `validateSavings`; watch them pass.
- [ ] **Step 5:** Break each rule on purpose once (amounts rounded down instead of up; periods rounded up; the 0 lower limit) and watch the right tests go red; restore.
- [ ] **Step 6: Commit.**

---

### Task 3: The savings route

**Files:** modify `src/worker/trips.ts`, `src/worker/index.ts`.

```ts
// trips.ts. Returns false when there was no such trip.
export function updateSavings(db: D1Database, id: string, savings: TripSavings): Promise<boolean>
```

- `PUT /api/trips/:id/savings`, matched by its own pattern: `validateSavings`; `updateSavings`; `200 { savings }`, `400 { errors }` or `404 { error }`.
- [ ] **Step 1:** `updateSavings` and the route.
- [ ] **Step 2: Check with curl** on the local database: save valid amounts (200) and read them back with the trip; a negative amount (400 on that field); an unknown trip (404); text that isn't JSON (400).
- [ ] **Step 3:** Typecheck and tests. **Commit.**

---

### Task 4: The note and the jar

**Files:** create `SavingsNote.tsx`, `Jar.tsx`; modify `TripView.tsx`, `Trips.module.css`, `src/client/api.ts`.

```ts
// api.ts
export function saveSavings(id: string, savings: TripSavings):
  Promise<{ ok: true; savings: TripSavings } | { ok: false; errors?: Record<string, string>; message?: string }>

// SavingsNote.tsx
export function SavingsNote(props: { trip: SavedTrip; tripTotal: number;
                                     announce: (message: string) => void })
// Jar.tsx
export function Jar(props: { percent: number })   // aria-hidden SVG
```

**Requirements** (from the spec):

- `TripView` shows the note only when `tripTiming(start, end, localToday())` is upcoming and its label isn't `now`, between the summary and the days. `TripView` gains an `announce` prop from `TripsPage`.
- Boxes keep their text in state, so typing updates the jar and figures straight away; blank or invalid text counts as 0 in the calculation.
- Labelled boxes with a visual "$"; **Save savings plan** with Saving… and an announced "Savings plan saved."; server errors beside their boxes with `aria-invalid` and `aria-describedby`, focus on the first; a failed request shows a message beside the button.
- The progress sentence, "Still to save", and the three amounts as highlighter tags (or only "Still to save" with fewer than 7 days); the done message when `done`.
- `Jar`: an SVG outline with golden coins filling to `percent`; animated only under `prefers-reduced-motion: no-preference`.
- Every new colour pair measured.

- [ ] **Step 1:** `saveSavings` and `Jar`.
- [ ] **Step 2:** `SavingsNote` and its place in `TripView`.
- [ ] **Step 3: Check in a real browser:** type amounts and watch the jar and figures; save, reload, reopen; reach the goal; text in a box shows an error beside it; keyboard only; reduce motion; the note absent on a past trip and on a trip that's "now"; phone width; colours measured. **Commit.**

---

### Task 5: Final checks, migration and going live (with Serina's approval)

- [ ] **Step 1:** The full checklist on `npm run preview`.
- [ ] **Step 2:** Update the README (the savings note).
- [ ] **Step 3:** With approval, in this order: `npx wrangler d1 migrations apply DB --remote`; merge `savings-planner` into `main`; `npm run deploy`.
- [ ] **Step 4:** Confirm from outside that every route, including `/api/trips/:id/savings`, still redirects to sign-in; Serina fills in a savings plan on the live site.
