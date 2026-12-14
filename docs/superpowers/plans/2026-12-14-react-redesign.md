# Family Travel Planner — React Redesign Implementation Plan

> **How this plan is used:** Task 1 (tooling) is done by Claude, and its files are given in full. Tasks 2–5 are mine (Serina's) to type: each gives the files, the exact props and types, the React idea it teaches, hints and the checks, but **not** finished components. Claude explains each idea in chat, reviews my work and runs the browser checks after every task. Task 6 is Claude, with my approval to merge and deploy. Steps use checkboxes (`- [ ]`).

**Goal:** Rebuild the page in React with a full-width sidebar layout and the golden-hour scrapbook look, without changing the Worker.

**Architecture:** Vite builds a React app from `src/client/` into `dist/`, which Wrangler serves as static assets; `/api/*` still runs the Worker first. In development, Vite's dev server forwards `/api/*` to `wrangler dev`, which keeps loading the key from `.dev.vars.local`.

**Tech stack:** React 19, Vite 8, `@vitejs/plugin-react`, CSS Modules, `@fontsource/caveat`, `@tabler/icons-react`, TypeScript, Cloudflare Workers, Vitest.

**Spec:** [`docs/superpowers/specs/2026-12-14-react-redesign-design.md`](../specs/2026-12-14-react-redesign-design.md)

**Branch:** `react-redesign`. Nothing merges to `main` until Task 6.

## Global constraints

- Unchanged: `src/worker/`, `src/shared/`, and the 29 tests. `npm test` must pass at the end of every task.
- `src/client/api.ts` is kept as-is and is the only way components talk to the Worker.
- Never `dangerouslySetInnerHTML`. Profile and Claude text is rendered with normal `{text}`.
- Every `Doodle` is `aria-hidden`. Handwriting (`Caveat`) is for headings and short labels only.
- Motion only under `@media (prefers-reduced-motion: no-preference)`.
- Every text and background pair passes WCAG AA: 4.5:1 for text, 3:1 for boundaries and focus rings.
- Keyboard: every control reachable, visible `:focus-visible` on every control.
- One `h1` (the app name, in the sidebar). Each screen's heading is an `h2` with id `plan-heading` or `family-heading` and `tabIndex={-1}`.
- The "Saved trips" signpost is not added.
- The key stays in `.dev.vars.local`. Claude never opens, creates or edits that file.
- British spelling in all copy.

## File structure

```
family-travel-planner/
├── vite.config.ts            Vite: root, build output, /api proxy      (Task 1)
├── vitest.config.ts          keeps Vitest looking at the whole repo    (Task 1)
├── wrangler.jsonc            assets now served from ./dist             (Task 1)
├── tsconfig.json             Worker + shared (unchanged)
└── src/client/
    ├── tsconfig.json         + JSX and Vite types                      (Task 1)
    ├── index.html            the page shell                            (Task 1)
    ├── main.tsx              starts React                              (Task 1)
    ├── api.ts                unchanged
    ├── styles/global.css     colours, fonts, focus, motion             (Task 1)
    ├── format.ts             money and date formatting                 (Task 2)
    ├── useHashScreen.ts      which screen is showing                   (Task 2)
    ├── App.tsx               shared state + layout                     (Task 2)
    └── components/
        ├── Doodle.tsx            + Doodle.module.css                   (Task 2)
        ├── LiveRegion.tsx                                              (Task 2)
        ├── Sidebar.tsx, Signpost.tsx  + Sidebar.module.css             (Task 2)
        ├── Banner.tsx            + Banner.module.css                   (Task 2)
        ├── notes.module.css      shared paper-note look                (Task 2)
        ├── family/  FamilyPage, NoteCard, ProfileForm, DeleteDialog    (Task 3)
        └── plan/    PlanPage, TripForm, PlaneLoader, DayCard,
                     TipsNote, TotalNote                                 (Task 4)
```

**Removed in Task 1:** `public/` and the old `src/client/main.ts`, `family.ts`, `plan.ts`, `dom.ts`, `status.ts`.

---

### Task 1: Tooling (Claude)

**Goal:** React renders a placeholder through Vite. `/api/*` reaches the Worker in development and in a production-style build. Tests and typecheck pass.

**Files:**
- Create: `vite.config.ts`, `vitest.config.ts`, `src/client/index.html`, `src/client/main.tsx`, `src/client/App.tsx` (a stub that Task 2 replaces), `src/client/styles/global.css`, `src/client/vite-env.d.ts`
- Modify: `package.json`, `wrangler.jsonc`, `src/client/tsconfig.json`, `.gitignore`
- Delete: `public/`, `src/client/main.ts`, `src/client/family.ts`, `src/client/plan.ts`, `src/client/dom.ts`, `src/client/status.ts`

- [ ] **Step 1: Install**

```bash
npm install react react-dom @tabler/icons-react @fontsource/caveat
```

```bash
npm install --save-dev vite @vitejs/plugin-react @types/react @types/react-dom
```

```bash
npm uninstall esbuild
```

- [ ] **Step 2: `vite.config.ts`**

```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  root: 'src/client',
  plugins: [react()],
  build: {
    outDir: '../../dist',
    emptyOutDir: true,
  },
  server: {
    // wrangler dev runs the Worker on 8787; Vite forwards API calls to it.
    proxy: { '/api': 'http://localhost:8787' },
  },
})
```

- [ ] **Step 3: `vitest.config.ts`**

Vitest would otherwise read `vite.config.ts` and only look inside `src/client`, missing every existing test.

```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { include: ['src/**/*.test.ts'] },
})
```

- [ ] **Step 4: `wrangler.jsonc`**: change `assets.directory` from `"./public"` to `"./dist"`. Keep `run_worker_first: ["/api/*"]`.

- [ ] **Step 5: `package.json` scripts**

```json
"scripts": {
  "dev:api": "mkdir -p dist && wrangler dev --env-file .dev.vars.local",
  "dev:web": "vite",
  "build": "vite build",
  "preview": "vite build && wrangler dev --env-file .dev.vars.local",
  "deploy": "vite build && wrangler deploy",
  "test": "vitest run",
  "typecheck": "tsc && tsc -p src/client"
}
```

- [ ] **Step 6: `src/client/tsconfig.json`**: add `"jsx": "react-jsx"` and `"types": ["vite/client"]` to `compilerOptions`, and include `.tsx` files.

- [ ] **Step 7: `src/client/index.html`**: `lang="en-NZ"`, the title, `<div id="root"></div>` and `<script type="module" src="/main.tsx"></script>`.

- [ ] **Step 8: `src/client/main.tsx`**: import the Caveat weights (500 and 700), `styles/global.css`, then render `<App />` into `#root` inside `<StrictMode>`.

- [ ] **Step 9: `src/client/styles/global.css`**: the shared foundation, so every component draws from one palette:
  - Colour variables from the approved mockup: paper `#FBF3E4`, note `#FFFDF7`, ink `#3A2B3F`, ink-soft `#6B5A70`, sidebar `#EADFF2`, sidebar edge `#C9B6E4`, wood `#DDAA76`, wood-current `#F4C98E`, wood-ink `#3A2414`, the four banner bands, the four highlighter colours, tape `#F2C9A0`, pin `#B5815C`.
  - `--font-hand: 'Caveat', cursive` and `--font-body: system-ui, …`.
  - Base text, the `:focus-visible` ring, `.visually-hidden`, and the reduced-motion block.
  - Every pair the stylesheet uses is measured, and the ratios are written beside the variables.

- [ ] **Step 10: `src/client/App.tsx` stub**: returns one `<h1>Family Travel Planner</h1>`. Task 2 replaces it entirely.

- [ ] **Step 11: Remove the old client.** Delete the files listed above and the `public/app.js` line in `.gitignore` (`dist/` is already ignored).

- [ ] **Step 12: Confirm the icon names exist** in the installed `@tabler/icons-react`: `IconButterfly`, `IconHeart`, `IconSparkles`, `IconFlower`, `IconCamera`, `IconCompass`, `IconCloud`, `IconSun`, `IconPlane`, `IconStar`, `IconLeaf`, `IconMap2`. Replace any that are missing with the closest that exists, and update Task 2's `DoodleName` list to match.

- [ ] **Step 13: Check**
  - `npm test`: 29 pass. `npm run typecheck`: clean.
  - Two terminals, `npm run dev:api` and `npm run dev:web`: the Vite address shows the stub heading, and `/api/health` through Vite's address returns `{"ok":true}`.
  - `npm run preview`: the built page is served by Wrangler, and `/api/health` still answers.

- [ ] **Step 14: Commit** (explicit paths, including the deletions).

---

### Task 2: App shell (Serina)

**Goal:** The sidebar layout, the sunset banner and the shared state are in place. Both screens show a placeholder under their banner, and switching works by keyboard.

**React ideas:** components and props, `useState`, `useEffect`, a custom hook, lifting state up, rendering lists, conditional rendering.

**Files:**
- Create: `src/client/format.ts`, `src/client/useHashScreen.ts`, `src/client/components/Doodle.tsx`, `Doodle.module.css`, `LiveRegion.tsx`, `Sidebar.tsx`, `Signpost.tsx`, `Sidebar.module.css`, `Banner.tsx`, `Banner.module.css`, `notes.module.css`
- Replace: `src/client/App.tsx`

**Produces (later tasks rely on these exact names):**

```ts
// useHashScreen.ts
export type Screen = 'plan' | 'family'
export function useHashScreen(): Screen

// format.ts
export function formatMoney(amount: number): string   // "$50.00"; 0 → "Free"
export function formatDate(date: string): string       // "Monday, 4 January"

// components/Doodle.tsx
export type DoodleName =
  | 'butterfly' | 'heart' | 'sparkles' | 'flower' | 'camera' | 'compass'
  | 'cloud' | 'sun' | 'plane' | 'star' | 'leaf' | 'map'
export function Doodle(props: { name: DoodleName; size?: number; tilt?: number; className?: string })

// components/LiveRegion.tsx
export function LiveRegion(props: { message: string })

// components/Sidebar.tsx and Signpost.tsx
export function Sidebar(props: { current: Screen })
export function Signpost(props: { href: string; label: string; current: boolean })

// components/Banner.tsx
export function Banner(props: { headingId: string; title: string; subtitle?: string })

// App.tsx holds:
//   const [profiles, setProfiles] = useState<Profile[]>([])
//   const [message, setMessage]   = useState('')
//   const screen = useHashScreen()
// and passes announce = setMessage to the screens.
```

**Requirements and hints:**

- **`useHashScreen`:** read `location.hash`; anything other than `#family` means `'plan'`. Listen for `hashchange` in a `useEffect`, and remove the listener in the effect's cleanup function. Ignore hashes that aren't screen names, so a future skip link can't flip screens.
  *Compared to JS:* the old `main.ts` did the same with `addEventListener`; a hook wraps it so any component can ask "which screen?"
- **Focus on screen change:** in `App`, a `useEffect` that runs when `screen` changes, **but not on first load**, focuses `document.getElementById(`${screen}-heading`)`. Hint: a `useRef(true)` flag that flips after the first run.
- **Loading profiles:** `App` calls `getProfiles()` once, in a `useEffect` with `[]` dependencies. On failure, keep `[]` and announce "Couldn't load your family. Please reload the page."
- **`Doodle`:** map each `DoodleName` to its Tabler icon component. Always render with `aria-hidden="true"`. `tilt` becomes `transform: rotate(…deg)`.
- **`Signpost`:** a real `<a href>`. Add `aria-current="page"` only when `current` is true. The wooden arrow shape is CSS (`clip-path`), so the text stays real text.
- **`Sidebar`:** the `h1` app name, a `<nav aria-label="Main">` holding a `<ul>` of two `Signpost`s (Plan a trip, Family) and a few `Doodle`s. Under 700px wide it becomes a row along the top.
- **`Banner`:** the four flat colour bands, `<h2 id={headingId} tabIndex={-1}>` with the title in Caveat, the optional subtitle, and a few doodles (plane, cloud, sun, butterfly).
- **`LiveRegion`:** `<div aria-live="polite" className="visually-hidden">{message}</div>`.
- **`notes.module.css`:** the shared paper-note, tape, pin and highlighter-tag classes, so Tasks 3 and 4 reuse one look.
- **Placeholders for now:** under each banner, one line of text saying what will go there.

- [ ] **Step 1:** `format.ts` and `useHashScreen.ts`.
- [ ] **Step 2:** `Doodle` and `LiveRegion`.
- [ ] **Step 3:** `Signpost` and `Sidebar`, with their CSS.
- [ ] **Step 4:** `Banner` and `notes.module.css`.
- [ ] **Step 5:** `App.tsx`: layout, shared state, focus effect.
- [ ] **Step 6: Check** (Claude runs these in a real browser as well):
  - Tab reaches both signposts; Enter switches screens; focus lands on the new screen's heading; `aria-current` moves.
  - Reloading on `#family` opens Family, with focus left alone.
  - Narrow the window below 700px: the signposts move to the top and nothing overlaps.
  - Every doodle is `aria-hidden`.
  - `npm test` and `npm run typecheck` clean.
- [ ] **Step 7: Commit.**

---

### Task 3: Family screen (Serina)

**Goal:** Family works exactly as in version 1, in the taped-note style.

**React ideas:** controlled inputs, form state, passing callbacks down, `useRef` for DOM access, async event handlers.

**Files:**
- Create: `src/client/components/family/FamilyPage.tsx`, `NoteCard.tsx`, `ProfileForm.tsx`, `DeleteDialog.tsx`, and a `Family.module.css`
- Modify: `src/client/App.tsx` (render `FamilyPage` on the Family screen)

**Interfaces:**

```ts
// Consumes: Profile (shared/types), saveProfiles (api.ts), Banner, Doodle, notes.module.css

export function FamilyPage(props: {
  profiles: Profile[]
  onSaved: (profiles: Profile[]) => void   // App calls setProfiles
  announce: (message: string) => void
})

export function NoteCard(props: {
  person: Profile
  onEdit: (person: Profile) => void
  onDelete: (person: Profile, trigger: HTMLButtonElement) => void
})

export function ProfileForm(props: {
  editing: Profile | null                  // null means "Add a person"
  onSubmit: (person: Profile) => Promise<string | null>  // returns an error message, or null when saved
  onCancel: () => void
})

export function DeleteDialog(props: {
  person: Profile | null                   // null means closed
  onConfirm: () => void
  onCancel: () => void
})
```

**Requirements (everything version 1 did):**

- `FamilyPage` starts with `<Banner headingId="family-heading" title="Who's coming?" />`, then the notes and the form.
- `NoteCard`: a taped note, slightly tilted; name in Caveat; "born 1952"; dietary, access and interests as highlighter tags. Edit and Delete buttons whose accessible names include the person ("Edit Grandma Jo"), using a visually hidden span.
- An empty list shows a dashed "+ Add someone" note that moves focus to the form's Name field.
- `ProfileForm`: controlled inputs (`value` + `onChange`). Checks name and birth year before submitting, with errors beside their fields (`aria-invalid`, `aria-describedby`), and focus on the first problem. New ids: `` `p_${crypto.randomUUID().slice(0, 8)}` ``. The heading and button change to "Edit {name}" and "Save changes" while editing, with a Cancel button.
- `FamilyPage` sends the **whole list** with `saveProfiles`. On success: `onSaved`, `announce("Saved {name}.")`, and focus back to that person's Edit button after an edit, or to Name after an add. A server error shows above the form.
- `DeleteDialog`: a native `<dialog>`. A `useRef` to the element and a `useEffect` call `showModal()` when `person` becomes non-null and `close()` when it becomes null. Cancel is the default (`autoFocus`). Cancel and Escape return focus to the Delete button that opened it; a confirmed delete moves focus to `family-heading` and announces "Deleted {name}."

- [ ] **Step 1:** `NoteCard`, showing the list from `profiles`.
- [ ] **Step 2:** `ProfileForm` for adding.
- [ ] **Step 3:** Editing and cancelling.
- [ ] **Step 4:** `DeleteDialog`.
- [ ] **Step 5: Check** (Claude runs these in a real browser too): empty-form errors and focus; adding `<b>Bob</b>` shows it literally; edit returns focus; Escape and Cancel return focus; a confirmed delete focuses the heading; changes survive a reload; switching to Plan already knows the new family.
- [ ] **Step 6: Commit.**

---

### Task 4: Plan screen (Serina)

**Goal:** Plan works exactly as in version 1, with the journal look and the paper plane.

**React ideas:** a single `status` value, derived values, conditional rendering, lists with keys.

**Files:**
- Create: `src/client/components/plan/PlanPage.tsx`, `TripForm.tsx`, `PlaneLoader.tsx`, `DayCard.tsx`, `TipsNote.tsx`, `TotalNote.tsx`, and a `Plan.module.css`
- Modify: `src/client/App.tsx` (render `PlanPage` on the Plan screen)

**Interfaces:**

```ts
// Consumes: Profile, TripRequest (shared/types), Itinerary, Day (shared/itinerary),
//           sumCosts (shared/costs), requestPlan (api.ts), formatMoney, formatDate, Banner, Doodle

type Status = 'idle' | 'planning' | 'done' | 'error'

export function PlanPage(props: { profiles: Profile[]; announce: (message: string) => void })

export function TripForm(props: {
  profiles: Profile[]
  onSubmit: (trip: TripRequest) => void
  errors: Record<string, string>
  busy: boolean
})

export function PlaneLoader()
export function DayCard(props: { day: Day; total: number })
export function TipsNote(props: { tips: string[] })
export function TotalNote(props: { total: number })
```

**Requirements:**

- `PlanPage` starts with `<Banner headingId="plan-heading" …>`. The title is "Plan a trip" until a plan exists, then the destination, with the dates and number of travellers as the subtitle.
- No profiles: "Add your family first" with a link to `#family`, instead of the form.
- `PlanPage` holds `status`, `itinerary`, `errors` and `message`. Submitting sets `status` to `'planning'`, clears old errors and results, and announces "Planning your trip. This usually takes under a minute." The result is `'done'` (render the plan, announce "Your plan is ready.", focus the itinerary title), `'error'` with field errors, or `'error'` with a message near the button.
- `TripForm`: the same fields as version 1. The submit button is disabled while `busy`. Server errors go beside their fields; for travellers and budget, every box in the group gets `aria-invalid` and `aria-describedby`. Focus goes to the first invalid field in form order. Ticked travellers stay ticked when the family changes.
- `PlaneLoader`: "Packing your bags…" in text, plus a plane doodle on a dashed path that drifts only under `prefers-reduced-motion: no-preference`.
- Results: an `h3` itinerary title (`tabIndex={-1}`), the summary, the "rough guide for the whole group" note, then a `DayCard` per day (journal note, date in words, theme, activities with time, title, cost tag and the pink "For your family" box, and the day total). `TipsNote` (pink, pinned) and `TotalNote` (blue) sit beside or below. Totals come from `sumCosts`, never from Claude.
- Use stable keys for lists: the day's `date`, and the day plus activity index for activities.

- [ ] **Step 1:** `TripForm` and the no-family message.
- [ ] **Step 2:** `PlanPage` status flow with `PlaneLoader`.
- [ ] **Step 3:** `DayCard`, `TipsNote`, `TotalNote`.
- [ ] **Step 4: Check** (Claude runs these in a real browser too): three server errors at once with focus on the first; one real plan (a few cents); the shown costs add up to every day total and the trip total; the plane is still with reduced motion on; focus lands on the itinerary title.
- [ ] **Step 5: Commit.**

---

### Task 5: Styling polish (Serina, with Claude measuring)

**Goal:** It looks like the approved mockup, or better, and every colour pair passes.

- [ ] **Step 1:** Tune spacing, tilts, tape and pins, doodle placement and the banner, with Vite hot-reloading as you go.
- [ ] **Step 2:** Claude measures every text and background pair actually used, including each banner band and each highlighter tag, and every boundary and focus ring. Anything below AA gets a darker or lighter shade until it passes.
- [ ] **Step 3:** Check at three widths: phone (about 375px), tablet (about 768px) and desktop. Nothing overlaps; the signposts move to the top on the phone.
- [ ] **Step 4: Commit.**

---

### Task 6: Final checks, merge and deploy (Claude, with approval)

- [ ] **Step 1:** The full manual checklist from the first plan's Task 12, in a real browser: keyboard only, one screen-reader pass, every validation message, reduced motion.
- [ ] **Step 2:** `npm test` and `npm run typecheck` clean; `npm run preview` works.
- [ ] **Step 3:** Update the README for the new scripts (`dev:api`, `dev:web`, `preview`).
- [ ] **Step 4:** With Serina's approval: merge `react-redesign` into `main`.
- [ ] **Step 5:** With Serina's approval: `npm run deploy`, then confirm from outside that every route still redirects to sign-in, and that Serina can plan a trip on the live site.
