# Family Travel Planner — React Redesign

**Date:** 2026-12-14
**Status:** Approved in brainstorming, awaiting implementation plan
**Branch:** `react-redesign`
**Builds on:** [the first design](2026-12-11-family-travel-planner-design.md), which stays in force except where this document changes it

## Purpose

The first version works, but it sits in a narrow column in the middle of the screen and looks plain. This redesign rebuilds the page in React with a full-width layout and a golden-hour scrapbook look, so the site is fun to use.

It has two goals, equally weighted:

- **The look:** a site my family enjoys opening.
- **Learning and portfolio:** I build the React components myself, in the stack employers recognise.

## What changes and what doesn't

**Unchanged:**

- The Worker, its three routes, validation and the Claude call.
- KV, Cloudflare Access and the live key.
- `src/shared/`: types, the itinerary schema and `sumCosts`.
- All 29 existing tests.

**Replaced:** everything in `src/client/` and `public/`. The page is rebuilt in React.

**Reversed decision:** the first design said "plain HTML, CSS and TS, no framework". This redesign uses React, for the reasons above.

## Look and feel

Inspired by golden-hour travel and scrapbook artwork. The approved mockup has:

- **Layout:** a sidebar down the left and content filling the rest of the width. Under about 700px wide, the sidebar becomes a row along the top.
- **Sidebar:** soft lavender (`#EADFF2`) with a dashed edge. Navigation is drawn as wooden signposts; the current one is lighter and outlined.
- **Banner:** a sunset in flat colour bands (lavender, dusty pink, coral, gold) with the trip name in handwriting.
- **Family members:** taped paper notes, slightly tilted, with needs and interests as highlighter tags.
- **Itinerary days:** taped journal notes. Costs are highlighter tags; "For your family" sits in a pink box.
- **Tips and trip total:** a pinned pink sticky note and a blue sticky note.
- **Doodles:** butterflies, sparkles, hearts, flowers, a camera, a compass, clouds and a sun.
- **Loading:** a paper plane drifting along a dashed path, with "Packing your bags…".

**Fonts:** Caveat for headings and short labels only; the system font for everything people read. Caveat is self-hosted so visitors aren't tracked by a font service.

**Artwork:** Tabler icons stand in for doodles now. Each doodle goes through one `Doodle` component, so my own Procreate art can replace them later without touching other components.

**Left out on purpose:** the "Saved trips" signpost, until that feature exists. A signpost that leads nowhere would mislead everyone, including screen-reader users.

## Architecture

```
src/client/
├── index.html
├── main.tsx            starts React
├── App.tsx             sidebar + current screen
├── api.ts              talks to the Worker (unchanged)
└── components/
    ├── Sidebar, Signpost, Banner, Doodle, LiveRegion
    ├── family/   NoteCard, ProfileForm, DeleteDialog
    └── plan/     TripForm, PlaneLoader, DayCard, TipsNote, TotalNote
```

| Tool | Job |
|---|---|
| React | Builds the page from components |
| Vite | Bundles the page into `dist/` and hot-reloads while styling |
| CSS Modules | One `.module.css` per component, so class names can't clash |
| `@fontsource/caveat` | Self-hosted handwriting font |
| `@tabler/icons-react` | Stand-in doodles |

**Production:** `vite build` writes `dist/`. Wrangler serves `dist/` as static assets and runs the Worker first for `/api/*` only, as now.

**Local development:** two terminals.

1. The Worker: `wrangler dev --env-file .dev.vars.local`, unchanged.
2. Vite's dev server, which forwards `/api/*` to the Worker.

The Cloudflare Vite plugin is not used. Plain Vite with a proxy keeps the key in `.dev.vars.local`, loaded exactly as it is today.

**Navigation:** a small hash hook (`#plan`, `#family`), not a router library. Two screens don't need one.

## Components and state

**Props down, events up.** Data flows down as props; children report what happened by calling functions they were given.

`App` holds the state that both screens share:

| State | Why it lives in `App` |
|---|---|
| `profiles` | Both screens need it. A change on Family is already known on Plan, with no reloading. |
| current screen | The sidebar and the content both depend on it. |
| announcement | One `LiveRegion` serves the whole page. |

| Component | Job | Props | State |
|---|---|---|---|
| `Sidebar`, `Signpost` | Signpost navigation | current screen | none |
| `Banner` | Sunset header | title, subtitle | none |
| `Doodle` | One decoration | icon, size, tilt | none |
| `LiveRegion` | Speaks updates | message | none |
| `NoteCard` | One family member | person, `onEdit`, `onDelete` | none |
| `ProfileForm` | Add or edit a person | person or none, `onSubmit`, `onCancel` | field values, errors |
| `DeleteDialog` | Confirm a delete | person, `onConfirm`, `onCancel` | none |
| `TripForm` | Where, when, who, budget | profiles, `onSubmit`, errors, busy | field values |
| `PlaneLoader` | Shown while planning | none | none |
| `DayCard` | One day | day, its total | none |
| `TipsNote`, `TotalNote` | The sticky notes | tips, or the total | none |

`PlanPage` holds one `status` value: `idle`, then `planning`, then `done` or `error`. What shows on screen follows from that single value, never from several flags that could contradict each other.

## Accessibility

Everything in the first design's Accessibility section still applies. That includes real links with `aria-current`, focus moving to the screen heading, field errors with `aria-invalid` and `aria-describedby`, the native delete dialog and its focus rules, the polite live region, and `textContent`-style rendering of all profile and Claude text. React's normal `{text}` rendering does this; `dangerouslySetInnerHTML` is never used.

New requirements from the new look:

- Every `Doodle` is `aria-hidden`.
- Handwriting is used only for headings and short labels.
- The paper plane moves only when motion is allowed. Under `prefers-reduced-motion` it stays still, and the words carry the meaning.
- Every text and background pair is measured before it ships, including text on each banner band and on each highlighter tag. A pair that misses WCAG AA (4.5:1 for text, 3:1 for boundaries and focus rings) is adjusted until it passes.
- Tilted notes are a visual effect only; reading order and focus order follow the page.

## Testing

- The 29 existing tests stay and must keep passing.
- No automated component tests in this round. The components mostly draw what they're given, and the logic they rely on is already tested.
- After each build step, a real-browser check: keyboard only, focus, field errors, the dialog, one real plan, and the shown totals adding up.

## Build order

| Step | What | Who |
|---|---|---|
| 1 | Vite and React set-up, the two-terminal workflow, fonts and icons installed, build wired to Cloudflare | Claude (plumbing) |
| 2 | `App`, `Sidebar`, `Signpost`, `Banner`, `Doodle`, `LiveRegion` | Me |
| 3 | Family screen: `NoteCard`, `ProfileForm`, `DeleteDialog` | Me |
| 4 | Plan screen: `TripForm`, `PlaneLoader`, `DayCard`, `TipsNote`, `TotalNote` | Me |
| 5 | Styling polish | Me, with Claude measuring contrast |
| 6 | Full checks, merge to `main`, deploy | Claude, with my approval |

Claude reviews each step and runs the browser checks before the next one starts. The live site stays on the current version until step 6.

## Who writes what

Claude sets up tooling and configuration (step 1) and explains each React idea in chat, comparing it to JavaScript I already know. I type the components and `App.tsx`. Claude does not write component code into files unless I explicitly ask.
