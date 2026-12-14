# Family Travel Planner — Dream Places

**Date:** 2026-12-15
**Status:** Approved in brainstorming, awaiting implementation plan
**Branch:** `dream-places`
**Builds on:** [the first design](2026-12-11-family-travel-planner-design.md), [the React redesign](2026-12-14-react-redesign-design.md), [saved trips](2026-12-14-saved-trips-design.md) and [the savings planner](2026-12-14-savings-planner-design.md), which stay in force

## Purpose

A family wishlist of places we'd love to visit "one day", before there's a date or a plan. Each dream says why we want to go and who's dreaming of it. One click turns a dream into a plan, and once we've been, the dream moves to *Dreams come true*.

## Decisions

| Decision | Choice | Why |
|---|---|---|
| What goes on it | Dream places, not favourite activities | Fits the "explore dream discover" tagline; activities can come later |
| What a dream holds | Place, why, a picture, and who's dreaming of it | Links dreams to the family without becoming a form to fill in |
| What you can do | Add, edit, delete; Plan this trip; We went! | Keeps the list, turns dreams into plans, and celebrates them |
| After "We went!" | Moves to *Dreams come true*, stamped with the month | Looking back on when a dream came true is part of the joy |
| Where it lives | A fourth signpost, **Dream places**, at `#dreams` | A dream isn't a trip yet, so Our trips stays tidy |
| Look | A taped polaroid with a painting | The most scrapbook-like of the three mockups |
| Picture | One of eight set paintings | Choosing is fun; a set list stays tidy and accessible |
| Storage | A `dreams` table in D1 | Each save touches one dream, so two people editing at once never overwrite each other |

## Data

Migration `0003_create_dreams.sql`:

```sql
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

Shared types (`src/shared/types.ts`):

```ts
export const PICTURES = [
  'mountains', 'beach', 'city', 'forest',
  'castle', 'wildlife', 'theme-park', 'anywhere',
] as const
export type Picture = (typeof PICTURES)[number]

export interface DreamInput {
  place: string
  why: string
  picture: Picture
  dreamerIds: string[]
}

export interface Dream extends DreamInput {
  id: string          // 'd_' + 8 characters, made by the Worker
  createdAt: string
  wentOn: string | null
}
```

**Dreamers are stored as Family ids** and turned into names when the page shows them. Anyone later removed from Family simply drops off the dream; nothing breaks. "Plan this trip" only passes on ids that are still in Family.

## API

| Route | Request | Response |
|---|---|---|
| `GET /api/dreams` | | `200 { dreams }` |
| `POST /api/dreams` | `DreamInput` | `201 { dream }` or `400 { errors }` |
| `PUT /api/dreams/:id` | `DreamInput` | `200 { dream }`, `400 { errors }` or `404` |
| `PUT /api/dreams/:id/went` | `{ wentOn: 'YYYY-MM-DD' }` or `{ wentOn: null }` | `200 { dream }`, `400 { errors }` or `404` |
| `DELETE /api/dreams/:id` | | `204` or `404` |

- `:id` matches only letters, digits, `_` and `-`, as with trips.
- Editing never changes `wentOn`; only the `/went` route does.
- **The page sends the date for "We went!"** from `localToday()`. The Worker runs on UTC, which is often still yesterday in New Zealand.
- A 404 answers `"That dream isn't here any more."`; a D1 failure answers `500` with `"Couldn't reach your dream places. Please try again."`
- Every SQL value goes through `.bind()`.

**Validation at the boundary** (pure functions in `src/worker/validate.ts`, errors keyed by field):

| Field | Rule | Message |
|---|---|---|
| `place` | trimmed, 1–80 characters | "Please enter a place, like Queenstown." / "Please keep the place to 80 characters or fewer." |
| `why` | trimmed, 0–200 characters; missing is `''` | "Please keep this to 200 characters or fewer." |
| `picture` | one of `PICTURES` | "Please choose a picture." |
| `dreamerIds` | an array of up to 20 strings, each 1–40 characters; duplicates removed; missing is `[]` | "Please choose people from your Family list." |
| `wentOn` | `null`, or a real calendar date as `YYYY-MM-DD` | "Please send a real date, like 2026-12-15." |

A body that isn't an object answers `errors.form`.

## The paintings

Eight paintings made for this feature (golden-hour gouache, 4:3, no text), one per picture: `mountains`, `beach`, `city`, `forest`, `castle`, `wildlife`, `theme-park`, `anywhere`.

- The originals are about 2.5 MB each. The repo gets small WebP copies (800 × 600, aiming for about 100 KB each) in `src/client/assets/dreams/`, named after their picture. They're made once with a command, not on every build, and the originals aren't committed.
- They're decorative (`alt=""`): the words beside them carry the meaning.

## The Dream places screen

**Signpost:** a fourth signpost, **Dream places**, under Our trips. The screen stays loaded in the background like the others, so half-typed text isn't lost when switching screens.

Top to bottom:

1. **Banner:** "Dream places".
2. **Add a dream**, a paper-note form:
   - **Place** (required) and **Why we want to go** (optional), each with a visible label.
   - **Picture:** a radio group inside a `<fieldset>` with the legend "Picture". Each option shows a small painting and its word ("Mountains"). Arrow keys move between them in the usual radio way.
   - **Who's dreaming of it:** a checkbox group inside a `<fieldset>`, one per Family member. With no Family yet: "Add people on the Family screen first." with a link.
   - **Save dream**; when editing, the heading reads "Edit Queenstown" and a **Cancel** button appears.
3. **The dreams:** taped polaroids, newest first. Each shows the painting, the place (handwriting), the why, the dreamers as highlighter tags, and four buttons: **Plan this trip**, **We went! ✓**, **Edit**, **Delete**.
4. **Dreams come true:** shown only when at least one dream has been ticked off. Polaroids carry a stamp, "We went! · December 2026", newest first, with **Move back to dreams** and **Delete**.

With no dreams at all: "No dream places yet. Where would your family love to go one day?"

**Plan this trip** opens the Plan screen with the destination and the still-existing dreamers filled in, focuses the start date, and announces "Planning Queenstown. Add your dates and budget." `App` holds the draft and hands it to the Plan screen.

**Edit** fills the form and moves focus to it; saving or cancelling returns focus to that dream's Edit button. **Delete** reuses the existing confirm dialog: "Delete the Queenstown dream? This can't be undone."

## Errors

- Form errors sit beside their fields with `aria-invalid` and `aria-describedby`; focus moves to the first. The page checks first for quick messages; the Worker checks again.
- Loading fails: "Couldn't load your dream places. Please reload the page."
- A save, tick, move back or delete fails: a message beside that control, and the control works again.
- A dream already deleted elsewhere: "That dream isn't here any more."

## Accessibility

Everything in the earlier specs still applies. In addition:

- Real `<fieldset>` and `<legend>` for the picture and dreamer groups.
- Button names include the place: "Plan this trip to Queenstown", "We went to Queenstown", "Edit Queenstown", "Delete Queenstown", "Move Queenstown back to dreams".
- Focus after each action: **We went!** → the dream in *Dreams come true* (its Move back button); **Move back** → the dream's We went! button; **Delete** → the screen heading; save and cancel as above.
- "We went to Queenstown!" and "Moved Queenstown back to dreams." are announced.
- Polaroid tilts are visual only; reading and focus order are unchanged.
- Every new colour pair is measured against WCAG AA, including the stamp.

## Testing

**Automated, test first:** `validateDream` (valid input; trimming; missing `why` and `dreamerIds`; empty, too-long place; too-long why; unknown picture; non-array or oversized dreamers; duplicate ids removed; non-object body) and `validateWentOn` (a real date; `null`; impossible dates like 2026-02-30; wrong shapes; missing).

**curl:** every route, including bad input, a missing dream and a malformed id.

**Real-browser checklist:** add, edit, cancel, delete; tick off and move back; Plan this trip; keyboard only; reduced motion; phone width; an empty Family; a removed Family member; contrast.

The existing 61 tests must keep passing.

## Going live

Migration `0003` must be applied to the live database **before** deploying. Then merge, deploy, and check that every route, including `/api/dreams`, still redirects to sign-in.

## Not in this version

- Reordering dreams.
- Linking a dream to the trip saved from it.
- Favourite activities.
- Sharing outside the family.

## Who writes what

As before: Claude builds each task and pauses for my review before every commit.
