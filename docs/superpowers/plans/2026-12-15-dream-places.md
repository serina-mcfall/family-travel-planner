# Dream Places Implementation Plan

> **How this plan is used:** Claude builds each task and pauses for Serina's review before every commit, as in the savings planner. Each task ends with a command or real-browser check. Steps use checkboxes (`- [ ]`).

**Goal:** A **Dream places** screen where the family keeps places they'd love to visit one day, each a taped polaroid with a painting, a "why" and who's dreaming of it; one click starts a plan, and "We went!" moves it to *Dreams come true*.

**Architecture:** Migration `0003` adds a `dreams` table to D1. Pure `validateDream` and `validateWentOn` check input at the boundary, written test first. Small D1 functions in `src/worker/dreams.ts` sit behind five routes. On the page, a fourth screen (`#dreams`) holds a form, the polaroids and the *Dreams come true* section; `App` hands a "plan draft" to the Plan screen.

**Tech stack:** as before (React 19, Vite, CSS Modules, Cloudflare Worker, D1, Vitest), plus `sharp` as a dev dependency, used once to shrink the paintings.

**Spec:** [`docs/superpowers/specs/2026-12-15-dream-places-design.md`](../specs/2026-12-15-dream-places-design.md)

**Branch:** `dream-places`. Nothing merges to `main` until Task 7.

## Global constraints

- Pictures are exactly: `mountains`, `beach`, `city`, `forest`, `castle`, `wildlife`, `theme-park`, `anywhere`.
- Place 1–80 characters, why 0–200 (both trimmed), up to 20 dreamer ids of 1–40 characters each.
- Error messages are copied word for word from the spec's validation table.
- Every SQL value goes through `.bind()`. Ids in paths match `[A-Za-z0-9_-]+`.
- The paintings are decorative (`alt=""`); the words carry the meaning.
- Everything from the earlier specs still applies: focus management, errors beside fields, measured colour pairs, no `dangerouslySetInnerHTML`, animation only under `prefers-reduced-motion: no-preference`.
- The key stays in `.dev.vars.local`; Claude never opens, creates or edits that file.
- Changes to an existing test file are declared to the guard hook before editing.
- The 61 existing tests keep passing at the end of every task.
- Commits use the noreply email already set in this repo's git config.

## File structure

```
migrations/0003_create_dreams.sql               the dreams table               (Task 1)
src/shared/types.ts                             + PICTURES, Picture, DreamInput, Dream (Task 1)
scripts/make-dream-images.mjs                   shrinks the paintings once     (Task 1)
src/client/assets/dreams/<picture>.webp         eight small paintings          (Task 1)
src/worker/validate.ts + validate.test.ts       + validateDream, validateWentOn (Task 2)
src/worker/dreams.ts                            D1 functions                   (Task 3)
src/worker/index.ts                             + the five dream routes        (Task 3)
src/client/api.ts                               + getDreams, saveDream, setWentOn, deleteDream (Task 4)
src/client/useHashScreen.ts                     + 'dreams' screen              (Task 4)
src/client/components/Sidebar.tsx               + Dream places signpost        (Task 4)
src/client/format.ts                            + formatMonthYear              (Task 4)
src/client/components/dreams/pictures.ts        picture names, words, images   (Task 4)
src/client/components/dreams/Polaroid.tsx       one dream                      (Task 4)
src/client/components/dreams/DreamsPage.tsx     the screen                     (Tasks 4–6)
src/client/components/dreams/Dreams.module.css  the look                       (Tasks 4–6)
src/client/components/dreams/DreamForm.tsx      add and edit                   (Task 5)
src/client/App.tsx                              + screen, plan draft           (Tasks 4, 6)
src/client/components/plan/PlanPage.tsx, TripForm.tsx  + accept the draft      (Task 6)
README.md                                       + dream places                 (Task 7)
```

---

### Task 1: Migration, types and the paintings

**Files:** create `migrations/0003_create_dreams.sql`, `scripts/make-dream-images.mjs`, `src/client/assets/dreams/*.webp`; modify `src/shared/types.ts`, `package.json`.

**Produces:** `PICTURES`, `Picture`, `DreamInput`, `Dream` (exactly as in the spec's Data section); the `dreams` table locally; eight `.webp` files named after their picture.

- [ ] **Step 1: The migration.**

```sql
-- Dream places: somewhere the family would love to go one day.
CREATE TABLE dreams (
  id         TEXT PRIMARY KEY,
  place      TEXT NOT NULL,
  why        TEXT NOT NULL DEFAULT '',
  picture    TEXT NOT NULL,
  dreamers   TEXT NOT NULL DEFAULT '[]',  -- JSON array of Family ids
  created_at TEXT NOT NULL,               -- ISO timestamp, set by the Worker
  went_on    TEXT                         -- 'YYYY-MM-DD', or NULL while still a dream
);
```

Run: `npx wrangler d1 migrations apply DB --local`. Expected: `0003_create_dreams.sql ✅`. **Not** `--remote` (that's Task 7).

- [ ] **Step 2: The types** in `src/shared/types.ts`:

```ts
// The eight paintings a dream can use. `as const` keeps the exact words,
// so `Picture` is the union 'mountains' | 'beach' | ... and nothing else.
export const PICTURES = [
  'mountains', 'beach', 'city', 'forest',
  'castle', 'wildlife', 'theme-park', 'anywhere',
] as const
export type Picture = (typeof PICTURES)[number]

// What someone fills in.
export interface DreamInput {
  place: string
  why: string
  picture: Picture
  dreamerIds: string[]
}

// A saved dream. wentOn is null while it's still a dream.
export interface Dream extends DreamInput {
  id: string
  createdAt: string
  wentOn: string | null
}
```

- [ ] **Step 3: The paintings.** `npm install --save-dev sharp`. Copy the eight originals into the session scratchpad, renamed `<picture>.png` (the mapping is in the brainstorm: Alpine Sunset Reflections → `mountains`, then `…AM-1` to `…AM-7` → `beach`, `city`, `forest`, `castle`, `wildlife`, `theme-park`, `anywhere`). `scripts/make-dream-images.mjs`:

```js
// Run once: node scripts/make-dream-images.mjs <folder of <picture>.png>
// Writes small WebP copies the page can load quickly.
import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const PICTURES = ['mountains', 'beach', 'city', 'forest', 'castle', 'wildlife', 'theme-park', 'anywhere']
const from = process.argv[2]
if (!from) {
  console.error('Usage: node scripts/make-dream-images.mjs <folder>')
  process.exit(1)
}
const to = 'src/client/assets/dreams'
await mkdir(to, { recursive: true })
for (const picture of PICTURES) {
  const info = await sharp(join(from, `${picture}.png`))
    .resize(800, 600, { fit: 'cover' })
    .webp({ quality: 78 })
    .toFile(join(to, `${picture}.webp`))
  console.log(`${picture}.webp ${Math.round(info.size / 1024)} KB`)
}
```

Run it. Expected: eight lines, each roughly 50–150 KB. Open two of them to check they still look right.

- [ ] **Step 4: Check.** `npm run typecheck` clean; `npm test` 61 passing; `npx wrangler d1 execute DB --local --command "SELECT name FROM pragma_table_info('dreams')"` lists the seven columns. **Commit** (migration, types, script, `package.json`, `package-lock.json`, the eight `.webp` files).

---

### Task 2: `validateDream` and `validateWentOn`, test first

**Files:** modify `src/worker/validate.ts`, `src/worker/validate.test.ts` (declare the test change to the guard first).

**Consumes:** `PICTURES`, `DreamInput`, `ValidationResult`, the existing `isRecord` and `parseDate`.
**Produces:** `validateDream(input: unknown): ValidationResult<DreamInput>`, `validateWentOn(input: unknown): ValidationResult<string | null>`.

- [ ] **Step 1: Write the failing tests** (add to `validate.test.ts`):

```ts
describe('validateDream', () => {
  const good = { place: 'Queenstown', why: 'See real snow', picture: 'mountains', dreamerIds: ['p_a', 'p_b'] }

  it('accepts a full dream', () => {
    expect(validateDream(good)).toEqual({ ok: true, value: good })
  })

  it('trims the place and why', () => {
    const result = validateDream({ ...good, place: '  Queenstown ', why: ' See real snow  ' })
    expect(result).toEqual({ ok: true, value: good })
  })

  it('treats a missing why and dreamers as empty', () => {
    const result = validateDream({ place: 'Rome', picture: 'city' })
    expect(result).toEqual({ ok: true, value: { place: 'Rome', why: '', picture: 'city', dreamerIds: [] } })
  })

  it('removes duplicate dreamers', () => {
    const result = validateDream({ ...good, dreamerIds: ['p_a', 'p_a', 'p_b'] })
    expect(result.ok && result.value.dreamerIds).toEqual(['p_a', 'p_b'])
  })

  it('needs a place', () => {
    expect(validateDream({ ...good, place: '   ' })).toEqual({
      ok: false,
      errors: { place: 'Please enter a place, like Queenstown.' },
    })
  })

  it('allows 80 characters of place but not 81', () => {
    expect(validateDream({ ...good, place: 'a'.repeat(80) }).ok).toBe(true)
    expect(validateDream({ ...good, place: 'a'.repeat(81) })).toEqual({
      ok: false,
      errors: { place: 'Please keep the place to 80 characters or fewer.' },
    })
  })

  it('allows 200 characters of why but not 201', () => {
    expect(validateDream({ ...good, why: 'a'.repeat(200) }).ok).toBe(true)
    expect(validateDream({ ...good, why: 'a'.repeat(201) })).toEqual({
      ok: false,
      errors: { why: 'Please keep this to 200 characters or fewer.' },
    })
  })

  it('needs one of the eight pictures', () => {
    for (const picture of ['volcano', '', undefined, 3]) {
      expect(validateDream({ ...good, picture })).toEqual({
        ok: false,
        errors: { picture: 'Please choose a picture.' },
      })
    }
  })

  it('rejects dreamers that are not a short list of ids', () => {
    const bad = ['p_a', ['p_a', 7], ['p_a', ''], ['x'.repeat(41)], Array.from({ length: 21 }, (_, i) => `p_${i}`)]
    for (const dreamerIds of bad) {
      expect(validateDream({ ...good, dreamerIds })).toEqual({
        ok: false,
        errors: { dreamerIds: 'Please choose people from your Family list.' },
      })
    }
  })

  it('reports every problem at once', () => {
    const result = validateDream({ place: '', picture: 'nope', dreamerIds: 'p_a' })
    expect(result.ok === false && Object.keys(result.errors).sort()).toEqual(['dreamerIds', 'picture', 'place'])
  })

  it('rejects a body that is not an object', () => {
    for (const input of [null, 'Queenstown', [good]]) {
      expect(validateDream(input)).toEqual({ ok: false, errors: { form: 'The dream was missing.' } })
    }
  })
})

describe('validateWentOn', () => {
  const message = 'Please send a real date, like 2026-12-15.'

  it('accepts a real date', () => {
    expect(validateWentOn({ wentOn: '2026-12-15' })).toEqual({ ok: true, value: '2026-12-15' })
  })

  it('accepts null, which moves a dream back', () => {
    expect(validateWentOn({ wentOn: null })).toEqual({ ok: true, value: null })
  })

  it('rejects impossible dates and wrong shapes', () => {
    for (const wentOn of ['2026-02-30', '15/12/2026', '2026-12-5', '', 20261215]) {
      expect(validateWentOn({ wentOn })).toEqual({ ok: false, errors: { wentOn: message } })
    }
  })

  it('rejects a missing date or a body that is not an object', () => {
    for (const input of [{}, null, 'x']) {
      expect(validateWentOn(input)).toEqual({ ok: false, errors: { wentOn: message } })
    }
  })
})
```

- [ ] **Step 2: Run and watch them fail.** `npx vitest run src/worker/validate.test.ts`. Expected: FAIL, `validateDream is not a function` (or an import error).

- [ ] **Step 3: Write the code** in `validate.ts`:

```ts
const MAX_PLACE = 80
const MAX_WHY = 200
const MAX_DREAMERS = 20
const MAX_ID = 40
const WENT_ON_MESSAGE = 'Please send a real date, like 2026-12-15.'

// Checks a dream from the page. Every problem is reported at once,
// keyed by field, so each message can sit beside its box.
export function validateDream(input: unknown): ValidationResult<DreamInput> {
  if (!isRecord(input)) return { ok: false, errors: { form: 'The dream was missing.' } }
  const errors: Record<string, string> = {}

  const place = typeof input.place === 'string' ? input.place.trim() : ''
  if (place === '') errors.place = 'Please enter a place, like Queenstown.'
  else if (place.length > MAX_PLACE) errors.place = 'Please keep the place to 80 characters or fewer.'

  const why = input.why === undefined ? '' : typeof input.why === 'string' ? input.why.trim() : null
  if (why === null || why.length > MAX_WHY) errors.why = 'Please keep this to 200 characters or fewer.'

  const picture = PICTURES.find((name) => name === input.picture)
  if (!picture) errors.picture = 'Please choose a picture.'

  const ids = input.dreamerIds === undefined ? [] : input.dreamerIds
  const idsOk =
    Array.isArray(ids) &&
    ids.length <= MAX_DREAMERS &&
    ids.every((id) => typeof id === 'string' && id.length >= 1 && id.length <= MAX_ID)
  if (!idsOk) errors.dreamerIds = 'Please choose people from your Family list.'

  if (Object.keys(errors).length > 0 || !picture || why === null || !idsOk) {
    return { ok: false, errors }
  }
  // A Set keeps the first of each id, in order.
  return { ok: true, value: { place, why, picture, dreamerIds: [...new Set(ids as string[])] } }
}

// Checks the "We went!" date: a real YYYY-MM-DD, or null to move a dream back.
export function validateWentOn(input: unknown): ValidationResult<string | null> {
  if (!isRecord(input) || !('wentOn' in input)) {
    return { ok: false, errors: { wentOn: WENT_ON_MESSAGE } }
  }
  if (input.wentOn === null) return { ok: true, value: null }
  return parseDate(input.wentOn) === null
    ? { ok: false, errors: { wentOn: WENT_ON_MESSAGE } }
    : { ok: true, value: input.wentOn as string }
}
```

- [ ] **Step 4: Run and watch them pass.** `npx vitest run src/worker/validate.test.ts`, then `npm test` (61 + the new tests).

- [ ] **Step 5: Break it on purpose.** Change `MAX_PLACE` to 81, watch "allows 80 characters of place but not 81" fail, put it back. Remove the `new Set`, watch "removes duplicate dreamers" fail, put it back. **Commit.**

---

### Task 3: The dream routes

**Files:** create `src/worker/dreams.ts`; modify `src/worker/index.ts`.

**Consumes:** `validateDream`, `validateWentOn`, `Dream`, `DreamInput`, `Picture`.
**Produces** (in `dreams.ts`, each taking `db: D1Database` first):
`listDreams(db): Promise<Dream[]>` · `insertDream(db, input: DreamInput): Promise<Dream>` · `updateDream(db, id, input): Promise<Dream | null>` · `setWentOn(db, id, wentOn: string | null): Promise<Dream | null>` · `deleteDream(db, id): Promise<boolean>`.

**Requirements:**

- A `DreamRow` interface for the table's columns and a `toDream(row)` that parses `dreamers` (JSON) and renames `created_at`/`went_on`.
- `listDreams` orders `created_at DESC`. The page splits dreams from dreams come true and sorts the latter by `wentOn`.
- `insertDream` makes `d_` + the first 8 characters of `crypto.randomUUID()` and `new Date().toISOString()`, and returns the new dream.
- `updateDream` and `setWentOn` run their `UPDATE`, return `null` when `meta.changes` is 0, otherwise read the row back with `SELECT … WHERE id = ?`. `updateDream` never touches `went_on`.
- Every value goes through `.bind()`.
- In `index.ts`: `DREAM_PATH = /^\/api\/dreams\/([A-Za-z0-9_-]+)$/`, `WENT_PATH = /^\/api\/dreams\/([A-Za-z0-9_-]+)\/went$/`, constants `DREAMS_FAILED = "Couldn't reach your dream places. Please try again."` and `DREAM_NOT_FOUND = "That dream isn't here any more."`. A `handleDreams(request, env, path)` like `handleTrips`, wrapped in the same `try`/`catch` that logs `Dreams failed: <message>` and answers `500 { error: DREAMS_FAILED }`.
- Responses exactly as the spec's API table. Any other method on a dream path answers `404 { error: 'Not found' }`.

- [ ] **Step 1:** `dreams.ts`.
- [ ] **Step 2:** The routes in `index.ts`.
- [ ] **Step 3: Check with curl** on `npm run dev:api` (local DB): add a dream (201, returns it with an id and `wentOn: null`); list (it's there); add with an empty place and an unknown picture (400, both errors); edit it (200, changed, `wentOn` still null); tick it off with `2026-12-15` (200); move it back with `null` (200); tick off with `2026-02-30` (400); edit, tick and delete an unknown id (404 each); a malformed id like `/api/dreams/a.b` (404 Not found); `POST` with a non-JSON body (400 `errors.form`); delete it (204) and list (gone). `npm run typecheck` clean, `npm test` passing. Delete any test data. **Commit.**

---

### Task 4: The screen, the signpost and the polaroids

**Files:** create `src/client/components/dreams/pictures.ts`, `Polaroid.tsx`, `DreamsPage.tsx`, `Dreams.module.css`; modify `api.ts`, `useHashScreen.ts`, `Sidebar.tsx`, `format.ts`, `App.tsx`.

**Produces:**

```ts
// api.ts
getDreams(): Promise<Dream[]>                    // throws on failure
saveDream(input: DreamInput, id?: string):       // POST without id, PUT with
  Promise<{ ok: true; dream: Dream } | { ok: false; errors?: Record<string, string>; message?: string }>
setWentOn(id: string, wentOn: string | null):
  Promise<{ ok: true; dream: Dream } | { ok: false; message: string }>
deleteDream(id: string): Promise<boolean>

// format.ts
formatMonthYear(date: string): string            // '2026-12-15' → 'December 2026' (UTC)

// pictures.ts
PICTURE_INFO: Record<Picture, { label: string; src: string }>  // label e.g. 'Theme park'; src from `import x from '../../assets/dreams/x.webp'`

// Polaroid.tsx
Polaroid(props: { dream: Dream; names: string[];
                  onPlan, onWent, onEdit, onDelete, onMoveBack: (dream: Dream) => void })

// DreamsPage.tsx
DreamsPage(props: { active: boolean; profiles: Profile[];
                    announce: (message: string) => void;
                    onPlan: (dream: Dream) => void })
```

**Requirements:**

- `Screen` gains `'dreams'`; `parseHash` maps `#dreams`. A fourth signpost, **Dream places**, under Saved trips. `App` draws `DreamsPage` hidden when inactive, like the others; heading id `dreams-heading`, so the existing screen-change focus works. `onPlan` is a no-op until Task 6.
- `DreamsPage` loads with `getDreams` whenever it becomes active (the same "ignore a slow answer" pattern as `TripsPage`). Loading: "Finding your dream places…". Failure: "Couldn't load your dream places. Please reload the page." None: "No dream places yet. Where would your family love to go one day?"
- Dreams (`wentOn === null`) newest first in a `<ul>`; **Dreams come true** (`h3`, only when non-empty) sorted by `wentOn` newest first.
- `Polaroid`: tape, slight alternating tilt (visual only), the painting (`alt=""`), the place in handwriting (an `h4`), the why, the dreamers as highlighter tags (names looked up from `profiles`; unknown ids dropped), and buttons with place-specific names: **Plan this trip** (`aria-label` "Plan this trip to Queenstown"), **We went! ✓** ("We went to Queenstown"), **Edit** ("Edit Queenstown"), **Delete** ("Delete Queenstown"). On a dream come true: a stamp "We went! · December 2026" and **Move back to dreams** ("Move Queenstown back to dreams") and **Delete**. Button ids: `dream-<id>-plan`, `-went`, `-edit`, `-delete`, `-back`.
- In this task the action buttons can log or do nothing; Tasks 5–6 wire them up.
- Every new colour pair measured (stamp text on stamp, tags, polaroid text); results noted as comments in the CSS.

- [ ] **Step 1:** API functions, `formatMonthYear`, `pictures.ts`.
- [ ] **Step 2:** Route, signpost, `App`.
- [ ] **Step 3:** `Polaroid` and `DreamsPage` with styles.
- [ ] **Step 4: Check in a real browser** with dreams added by curl (one ticked off): the signpost and `aria-current`; focus moves to the heading on switching; loading, empty and error states (stop the Worker for the error); both sections and their order; names from Family, a removed member dropped; the paintings load and are hidden from the accessibility tree; phone width; contrast. **Commit.**

---

### Task 5: Adding and editing

**Files:** create `src/client/components/dreams/DreamForm.tsx`; modify `DreamsPage.tsx`, `Dreams.module.css`.

**Produces:** `DreamForm(props: { profiles: Profile[]; editing: Dream | null; onSave: (input: DreamInput) => Promise<Record<string, string> | string | null>; onCancel: () => void })`. `onSave` resolves `null` on success, field errors, or a message for the whole form. `DreamsPage` gives the form `key={editing?.id ?? 'new'}` so it starts fresh for each dream.

**Requirements:**

- A paper-note `<form noValidate>` headed "Add a dream", or "Edit Queenstown" when editing (`id="dream-form-heading"`).
- **Place** (`id="dream-place"`) and **Why we want to go** (`id="dream-why"`), with visible labels and `maxLength` hints matching the limits.
- **Picture:** `<fieldset>` with `<legend>Picture</legend>`; eight real `<input type="radio" name="dream-picture">`, each inside its `<label>` with a small painting (`alt=""`) and its word. The chosen one has a clear visual mark as well as the browser's own; focus is visible on each.
- **Who's dreaming of it:** `<fieldset>` with a legend and a checkbox per Family member. With none: "Add people on the Family screen first." and a link to `#family`.
- Page-side checks mirror `validateDream` for quick messages (place required/length, why length, picture chosen). Errors beside fields with `aria-invalid` and `aria-describedby` (for the fieldsets, on the fieldset, with the message inside it); focus the first problem after drawing, using the "errors object in an effect" pattern from `ProfileForm`.
- **Save dream** shows "Saving…" while busy (`aria-disabled`); success announces "Saved the Queenstown dream." and, when adding, clears the form and focuses Place; when editing, returns to "Add a dream" and focuses that dream's Edit button. **Cancel** (editing only) does the same without saving.
- **Edit** on a polaroid sets `editing` and focuses `dream-place` (after drawing).
- `DreamsPage` updates its list from the returned dream instead of reloading.

- [ ] **Step 1:** `DreamForm`.
- [ ] **Step 2:** Wire add and edit into `DreamsPage`.
- [ ] **Step 3: Check in a real browser:** add with only a place and picture; add with everything; every error case (focus on the first; messages linked); arrow keys in the picture group; edit and save; edit and cancel (focus back on Edit); an empty Family; keyboard only; phone width. **Commit.**

---

### Task 6: We went!, moving back, deleting and Plan this trip

**Files:** modify `DreamsPage.tsx`, `App.tsx`, `src/client/components/plan/PlanPage.tsx`, `TripForm.tsx`.

**Produces:** `interface PlanDraft { destination: string; travellerIds: string[]; key: number }` (in `App.tsx`, exported for the Plan files); `PlanPage` and `TripForm` take `draft: PlanDraft | null`.

**Requirements:**

- **We went!** calls `setWentOn(id, localToday())`; on success moves the dream into *Dreams come true*, announces "We went to Queenstown!" and focuses its `-back` button. **Move back** calls `setWentOn(id, null)`, announces "Moved Queenstown back to dreams." and focuses its `-went` button. Failures show a message beside the polaroid's buttons and focus stays put.
- **Delete** uses the shared `DeleteDialog` with "Delete the Queenstown dream? This can't be undone."; Cancel returns focus to that Delete button; success removes it, announces "Deleted the Queenstown dream." and focuses `dreams-heading`; failure shows a message and focuses the Delete button.
- **Plan this trip:** `App` keeps `planDraft` state and a `focusAfterSwitch` ref. `onPlan(dream)` sets the draft (destination = place, travellerIds = dreamers still in Family, key = a counter so the same dream twice still applies), sets `focusAfterSwitch.current = 'trip-startDate'`, sets `location.hash = '#plan'` and announces "Planning Queenstown. Add your dates and budget." The screen-change effect focuses `focusAfterSwitch.current` (then clears it) instead of the heading when it's set. (Doing the focus in `App` avoids a race: child effects run before parent effects, so the heading would otherwise win.)
- `TripForm` applies a new draft (by `key`) in an effect: sets the destination and the ticked travellers, leaving dates, budget and notes as they were.

- [ ] **Step 1:** We went!, Move back, Delete.
- [ ] **Step 2:** The plan draft through `App`, `PlanPage` and `TripForm`.
- [ ] **Step 3: Check in a real browser:** tick off (stamp month, section, focus, announcement); move back; delete and cancel; a failure (stop the Worker); Plan this trip (destination and travellers filled, focus on the start date, announced), twice from the same dream, and from a dream with a removed member; reduced motion; keyboard only; phone width. **Commit.**

---

### Task 7: Final checks and going live (with Serina's approval)

- [ ] **Step 1:** The full checklist on `npm run preview`.
- [ ] **Step 2:** Update the README (Dream places, the new routes and table, the image script).
- [ ] **Step 3:** With approval, in this order: `npx wrangler d1 migrations apply DB --remote`; merge `dream-places` into `main`; `npm run deploy`; push `main` to GitHub.
- [ ] **Step 4:** Confirm from outside that every route, including `/api/dreams`, still redirects to sign-in; Serina adds the family's first real dream.
