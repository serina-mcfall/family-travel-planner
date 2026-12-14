# Saved Trips Implementation Plan

> **How this plan is used:** Claude builds each task and pauses for Serina's review before every commit, as in the redesign. Each task ends with a real-browser or command check. Steps use checkboxes (`- [ ]`).

**Goal:** Save a planned trip on demand, list saved trips as postcards under Coming up and Memories, and open or delete them.

**Architecture:** A new D1 database (binding `DB`) holds a `trips` table created by a committed migration. Four Worker routes read and write it; saving is validated with the same rules and schema as planning. The React app gains a third screen (`#trips`, `#trips/<id>`) that reuses the itinerary components.

**Tech stack:** Cloudflare D1, Wrangler migrations, the existing Worker, React, CSS Modules, Vitest.

**Spec:** [`docs/superpowers/specs/2026-12-14-saved-trips-design.md`](../specs/2026-12-14-saved-trips-design.md)

**Branch:** `saved-trips`. Nothing merges to `main` until Task 7.

## Global constraints

- The family list stays in KV; only trips use D1.
- Totals are never stored; `sumCosts` works them out whenever a trip is shown or listed.
- Traveller names are copied into a trip at save time.
- Every SQL value goes through `.bind()`, never into the SQL string.
- Everything from the earlier specs still applies: no `dangerouslySetInnerHTML`, doodles `aria-hidden`, focus management, measured colour pairs, reduced motion.
- The key stays in `.dev.vars.local`; Claude never opens, creates or edits that file.
- The 29 existing tests keep passing at the end of every task.

## File structure

```
migrations/0001_create_trips.sql        the trips table                    (Task 1)
wrangler.jsonc                          + d1_databases binding             (Task 1)
src/shared/types.ts                     + TravellerSnapshot, SavedTrip,
                                          TripSummary                       (Task 1)
src/shared/timing.ts  + timing.test.ts  tripTiming, Coming up / Memories   (Task 2)
src/worker/validate.ts + test           + validateSavedTrip                (Task 2)
src/worker/trips.ts                     D1 reads and writes                (Task 3)
src/worker/index.ts                     + four /api/trips routes           (Task 3)
src/client/api.ts                       + saveTrip, getTrips, getTrip,
                                          deleteTrip                        (Task 4)
src/client/useHashScreen.ts             + 'trips' screen and trip id       (Task 4)
src/client/components/Sidebar.tsx       + Saved trips signpost             (Task 4)
src/client/components/DeleteDialog.tsx  moved up and made general          (Task 4)
src/client/components/plan/SaveTrip.tsx the Save this trip button          (Task 5)
src/client/components/trips/            TripsPage, Postcard, TripView,
                                          Trips.module.css                  (Task 6)
```

---

### Task 1: Database and shared types

**Files:** create `migrations/0001_create_trips.sql`; modify `wrangler.jsonc`, `src/shared/types.ts`, `src/worker/index.ts` (the `Env` type).

- [ ] **Step 1: Create the database** in Oceania, close to New Zealand:

```bash
npx wrangler d1 create family-travel-planner --location oc
```

Copy the `database_id` it prints. (An id is an address, not a secret.)

- [ ] **Step 2: Bind it** in `wrangler.jsonc`:

```jsonc
"d1_databases": [
  { "binding": "DB", "database_name": "family-travel-planner", "database_id": "PASTE-ID" }
]
```

- [ ] **Step 3: The migration**, `migrations/0001_create_trips.sql`:

```sql
CREATE TABLE trips (
  id           TEXT PRIMARY KEY,
  destination  TEXT NOT NULL,
  start_date   TEXT NOT NULL,
  end_date     TEXT NOT NULL,
  budget_level TEXT NOT NULL,
  notes        TEXT,
  travellers   TEXT NOT NULL,
  itinerary    TEXT NOT NULL,
  saved_at     TEXT NOT NULL
);

CREATE INDEX trips_by_start ON trips (start_date);
```

- [ ] **Step 4: Apply it locally only** (the live database is migrated in Task 7):

```bash
npx wrangler d1 migrations apply DB --local
```

- [ ] **Step 5: Shared types**, added to `src/shared/types.ts`:

```ts
export interface TravellerSnapshot { id: string; name: string }

export interface SavedTrip {
  id: string
  destination: string
  startDate: string
  endDate: string
  budgetLevel: BudgetLevel
  notes?: string
  travellers: TravellerSnapshot[]
  itinerary: Itinerary
  savedAt: string
}

export interface TripSummary {
  id: string
  destination: string
  startDate: string
  endDate: string
  travellerCount: number
  total: number
  savedAt: string
}
```

- [ ] **Step 6:** Add `DB: D1Database` to `Env`.
- [ ] **Step 7: Check:** `npx wrangler d1 execute DB --local --command "SELECT name FROM sqlite_master WHERE type='table'"` lists `trips`; typecheck and 29 tests pass.
- [ ] **Step 8: Commit.**

---

### Task 2: The two pure functions, test first

**Files:** create `src/shared/timing.ts`, `src/shared/timing.test.ts`; modify `src/worker/validate.ts`, `src/worker/validate.test.ts`.

**Produces:**

```ts
// timing.ts. `today` is passed in, so tests never depend on the real date.
export type TripGroup = 'upcoming' | 'past'
export function tripTiming(
  startDate: string, endDate: string, today: string,
): { group: TripGroup; label: string }   // label is '' for past trips
export function localToday(): string      // the device's date as YYYY-MM-DD

// validate.ts
export function validateSavedTrip(
  input: unknown, profiles: Profile[],
): ValidationResult<{ trip: TripRequest; itinerary: Itinerary }>
```

**`tripTiming` cases** (all with `today = '2027-01-10'`):

| Trip | Expected |
|---|---|
| 2027-01-08 to 2027-01-12 (on now) | upcoming, `now` |
| 2027-01-05 to 2027-01-10 (ends today) | upcoming, `now` |
| 2027-01-10 to 2027-01-10 (one day, today) | upcoming, `now` |
| 2027-01-11 to 2027-01-12 | upcoming, `tomorrow` |
| 2027-01-15 to 2027-01-16 | upcoming, `in 5 days` |
| 2027-01-23 to 2027-01-24 (13 days) | upcoming, `in 13 days` |
| 2027-01-24 to 2027-01-25 (14 days) | upcoming, `in 2 weeks` |
| 2027-01-30 to 2027-01-31 (20 days) | upcoming, `in 2 weeks` |
| 2027-01-31 to 2027-02-01 (21 days) | upcoming, `in 3 weeks` |
| 2027-01-05 to 2027-01-09 (ended yesterday) | past, `''` |

Day counts use `Date.UTC`, like the existing validation, so time zones can't shift them.

**`validateSavedTrip` cases** (profiles `p_a`, `p_b`; a valid trip and a valid sample itinerary as the base):

| Case | Expected |
|---|---|
| Valid | `ok: true`, with `trip` and `itinerary` |
| Body is `null` | error on `form` |
| `itinerary` missing | error on `itinerary` |
| `itinerary` with a day whose `activities` isn't a list | error on `itinerary` |
| Trip with an unknown traveller | error on `travellerIds` |
| Trip with an end date before the start | error on `endDate` |

- [ ] **Step 1:** Write the `tripTiming` tests; watch them fail.
- [ ] **Step 2:** Write `tripTiming` and `localToday`; watch them pass.
- [ ] **Step 3:** Write the `validateSavedTrip` tests (declaring the change to the existing test file first, as the guard hook requires); watch them fail.
- [ ] **Step 4:** Write `validateSavedTrip`, reusing `validateTripRequest` and `ItinerarySchema.safeParse`; watch them pass.
- [ ] **Step 5:** Break each on purpose once (for example, `>` instead of `>=` for "ends today") and watch a test go red; restore.
- [ ] **Step 6: Commit.**

---

### Task 3: Worker routes

**Files:** create `src/worker/trips.ts`; modify `src/worker/index.ts`.

**Produces:**

```ts
// trips.ts
export function insertTrip(db: D1Database, trip: TripRequest, itinerary: Itinerary,
                           travellers: TravellerSnapshot[]): Promise<string>  // the new id
export function listTrips(db: D1Database): Promise<TripSummary[]>             // by start_date
export function getTrip(db: D1Database, id: string): Promise<SavedTrip | null>
export function deleteTrip(db: D1Database, id: string): Promise<boolean>      // false if not found
```

**Routes** (paths matched with one regular expression for `/api/trips/:id`):

| Route | Behaviour |
|---|---|
| `POST /api/trips` | Read profiles from KV; `validateSavedTrip`; copy traveller names; `insertTrip`; `201 { id }` or `400 { errors }` |
| `GET /api/trips` | `200 { trips }` |
| `GET /api/trips/:id` | `200 { trip }` or `404 { error }` |
| `DELETE /api/trips/:id` | `204` or `404 { error }` |

Ids are `` `t_${crypto.randomUUID().slice(0, 8)}` ``. Every value is passed with `.bind()`. A D1 failure is logged briefly and returns `500 { error }`.

- [ ] **Step 1:** Write `trips.ts`.
- [ ] **Step 2:** Add the routes.
- [ ] **Step 3: Check with curl** against `npm run dev:api` (local D1, local KV): save a valid trip (201); list it (with the right total); fetch it; save with an unknown traveller (400); fetch and delete an unknown id (404); delete the trip (204) and confirm the list is empty.
- [ ] **Step 4:** Typecheck and tests. **Commit.**

---

### Task 4: Client plumbing, navigation and a general delete dialog

**Files:** modify `src/client/api.ts`, `src/client/useHashScreen.ts`, `src/client/App.tsx`, `src/client/components/Sidebar.tsx`; move `src/client/components/family/DeleteDialog.tsx` to `src/client/components/DeleteDialog.tsx` and update `FamilyPage.tsx`.

**Produces:**

```ts
// api.ts
export function saveTrip(trip: TripRequest, itinerary: Itinerary):
  Promise<{ ok: true; id: string } | { ok: false; message: string }>
export function getTrips(): Promise<TripSummary[]>               // throws on failure
export function getTrip(id: string): Promise<SavedTrip | null>   // null on 404; throws otherwise
export function deleteTrip(id: string): Promise<boolean>         // false on failure

// useHashScreen.ts
export type Screen = 'plan' | 'family' | 'trips'
export function useHashRoute(): { screen: Screen; tripId: string | null }
//   #trips → { 'trips', null }; #trips/t_abc → { 'trips', 't_abc' }

// DeleteDialog.tsx (general)
export function DeleteDialog(props: {
  message: string | null      // null means closed
  onConfirm: () => void
  onCancel: () => void
})
```

- [ ] **Step 1:** API helpers.
- [ ] **Step 2:** `useHashRoute` (replacing `useHashScreen`), App's focus effect updated so moving between `#trips` and `#trips/<id>` is handled by the trips screen itself.
- [ ] **Step 3:** The **Saved trips** signpost.
- [ ] **Step 4:** Move and generalise `DeleteDialog`; Family keeps working exactly as before.
- [ ] **Step 5: Check in a browser:** three signposts, keyboard switching, `aria-current`; the whole Family delete flow unchanged. Typecheck and tests. **Commit.**

---

### Task 5: Save this trip

**Files:** create `src/client/components/plan/SaveTrip.tsx`; modify `PlanPage.tsx`, `Plan.module.css`.

```ts
export function SaveTrip(props: {
  trip: TripRequest
  itinerary: Itinerary
  announce: (message: string) => void
})
```

- Holds its own status: `idle`, `saving`, `saved` or `error`. `PlanPage` renders it with `key` set to the itinerary title plus the start date, so a new plan resets it.
- `saving`: button disabled. `saved`: the button reads **Saved ✓** (disabled, focus stays on it) with an **Open in Saved trips** link to `#trips/<id>`; announce "Saved to your trips." `error`: the message beside the button, and the button works again.

- [ ] **Step 1:** Build `SaveTrip` and place it under the results.
- [ ] **Step 2: Check:** plan one real trip (a few cents), save it, see "Saved ✓", follow the link (the trips screen can be a placeholder until Task 6), plan again and see the button reset. **Commit.**

---

### Task 6: The Saved trips screen

**Files:** create `src/client/components/trips/TripsPage.tsx`, `Postcard.tsx`, `TripView.tsx`, `Trips.module.css`; modify `App.tsx`.

```ts
export function TripsPage(props: { tripId: string | null; announce: (m: string) => void })
export function Postcard(props: { trip: TripSummary; timing: { group: TripGroup; label: string };
                                  onDelete: (trip: TripSummary) => void })
export function TripView(props: { trip: SavedTrip; onDelete: () => void })
```

**Requirements** (all from the spec):

- `TripsPage` loads the list with `getTrips` when shown and after each delete; splits it with `tripTiming(…, localToday())`; Coming up soonest first, Memories most recent first; leaves out an empty group's heading; shows the empty message with a link to `#plan`.
- Banner **Our trips** (`trips-heading`) for the list; for a trip, the destination with dates and number of travellers (`trip-heading`), focused when the trip opens.
- `Postcard`: one link (`href="#trips/<id>"`) whose text gives destination, dates, countdown, travellers and total; the stamp is decorative; a separate Delete button named "Delete the {destination} trip".
- `TripView`: **← All trips** link, then `DayCard`s, `TotalNote`, `TipsNote`, then **Delete this trip**.
- A trip id that returns `null`: "That trip isn't here any more." with a link to `#trips`.
- `getTrips` failing: "Couldn't load your trips. Please reload the page." (and the same for `getTrip` failing for any reason other than not found).
- Deleting uses the general `DeleteDialog` ("Delete the Napier trip? This can't be undone."). After a delete from the list, focus moves to `trips-heading`; after a delete from inside, the address becomes `#trips` and focus moves to `trips-heading`. A failed delete shows a message and returns focus to the Delete button.
- Every new colour pair measured.

- [ ] **Step 1:** `Postcard` and the list.
- [ ] **Step 2:** `TripView`, opening and Back.
- [ ] **Step 3:** Deleting from both places.
- [ ] **Step 4: Check in a real browser:** the saved trip from Task 5 appears under Coming up with the right countdown; open it; Back returns to the list; a made-up id shows the "isn't here" message; delete from inside and from the list, with focus as described; keyboard only; phone width; colours measured. **Commit.**

---

### Task 7: Final checks, merge and deploy (with Serina's approval)

- [ ] **Step 1:** The full checklist on `npm run preview`.
- [ ] **Step 2:** Update the README (saved trips, D1, the migration command).
- [ ] **Step 3:** With approval: merge `saved-trips` into `main`.
- [ ] **Step 4:** With approval: apply the migration to the live database, then deploy:

```bash
npx wrangler d1 migrations apply DB --remote
```

```bash
npm run deploy
```

- [ ] **Step 5:** Confirm from outside that every route, including `/api/trips`, still redirects to sign-in; Serina saves a real trip on the live site.
