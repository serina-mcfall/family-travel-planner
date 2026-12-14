# Family Travel Planner — Savings Planner

**Date:** 2026-12-14
**Status:** Approved in brainstorming, awaiting implementation plan
**Branch:** `savings-planner`
**Builds on:** [the first design](2026-12-11-family-travel-planner-design.md), [the React redesign](2026-12-14-react-redesign-design.md) and [saved trips](2026-12-14-saved-trips-design.md), which stay in force

## Purpose

A plan's total only covers activities and meals. The savings planner adds the costs Claude doesn't know about, works out how much to put aside before the trip, and shows progress as a savings jar filling up.

## Decisions

| Decision | Choice | Why |
|---|---|---|
| Where it lives | On each saved trip that hasn't started | It gets the trip total and dates for free, and everything about one trip stays in one place |
| Extra costs | Three set boxes: getting there and back, accommodation, spending money | Quick to fill in and covers most trips |
| How often to save | Weekly, fortnightly and monthly, all shown at once | Families are paid on different cycles; no extra control needed |
| Progress | An "Already saved" box and a savings jar | One number to update, and watching the jar fill is rewarding |
| Storage | Four new columns on the `trips` table | One trip has exactly one savings plan |

## Data

Migration `0002_add_savings.sql`:

```sql
ALTER TABLE trips ADD COLUMN travel_cost        INTEGER NOT NULL DEFAULT 0;
ALTER TABLE trips ADD COLUMN accommodation_cost INTEGER NOT NULL DEFAULT 0;
ALTER TABLE trips ADD COLUMN spending_cost      INTEGER NOT NULL DEFAULT 0;
ALTER TABLE trips ADD COLUMN already_saved      INTEGER NOT NULL DEFAULT 0;
```

All amounts are whole New Zealand dollars. Existing saved trips get zeros.

A shared type, added to `SavedTrip` as `savings`:

```ts
interface TripSavings {
  travel: number
  accommodation: number
  spending: number
  saved: number
}
```

## The maths (`savingsPlan`, a pure function)

Inputs: the trip total (from `sumCosts`), the three extra costs, the amount already saved, the trip's start date, and today's date (passed in, as with `tripTiming`).

| Output | Rule |
|---|---|
| `goal` | trip total + travel + accommodation + spending, rounded up to whole dollars |
| `left` | `goal − saved`, never below 0 |
| `percent` | `saved ÷ goal`, as a whole number rounded down, never above 100; 100 when `goal` is 0 |
| `done` | `left` is 0 |
| `daysToGo` | days from today until the first day of the trip |
| `perWeek` | `left ÷ weeks`, rounded up, where `weeks` is whole weeks to go (`daysToGo ÷ 7`, rounded down) |
| `perFortnight` | the same, with whole fortnights (`÷ 14`), at least 1 |
| `perMonth` | the same, with whole months (`÷ 30`), at least 1 |

- **Rounding down the number of periods, and up the amount**, means you always end up with a little extra rather than short.
- **Fewer than 7 days to go:** no per-period amounts; the note shows only what's still to save.
- A period count is never less than 1, so there's never a division by zero.

## API

| Route | Request | Response |
|---|---|---|
| `PUT /api/trips/:id/savings` | `{ travel, accommodation, spending, saved }` | `200 { savings }`, `400 { errors }` or `404` |

`GET /api/trips/:id` now returns `savings` with the trip.

**Validation at the boundary** (`validateSavings`, a pure function): each field must be a whole number from 0 to 1,000,000. A missing field counts as 0. Errors are keyed by field name, so each appears beside its box.

## The "Saving for this trip" note

Shown on an opened saved trip only when its timing is **Coming up** and the trip hasn't started (not "now", not a memory). It sits between the summary and the days.

- The trip total from the plan, read-only.
- Three labelled number boxes with a "$" shown before each: **Getting there and back**, **Accommodation**, **Spending money**.
- The goal.
- A labelled **Already saved** box.
- The jar, and the words "$450 of $1,675 saved (26%)".
- "Still to save: $1,225", then the amounts as highlighter tags, for example with 30 days to go: "$307 a week · $613 a fortnight · $1,225 a month" (or only the amount still to save, with fewer than 7 days to go).
- When `done`: "You've saved enough for this trip! 🎉" and a full jar.
- A **Save savings plan** button. While saving it reads "Saving…"; on success "Savings plan saved." is announced; on failure a message appears beside the button and it works again.
- The jar and amounts update as you type, before saving. Blank boxes count as 0. Text that isn't a whole number shows an error beside its box when saving, and the calculation treats it as 0 until fixed.

## The jar

- Drawn with SVG in code: a jar outline that fills from the bottom with golden coins to `percent`.
- Decorative only (`aria-hidden`); the words carry the meaning.
- The fill animates only under `prefers-reduced-motion: no-preference`; otherwise it is drawn at its level straight away.

## Accessibility

Everything in the earlier specs still applies. In addition:

- Every box has a visible label; the "$" is visual and not part of the label.
- Errors use `aria-invalid` and `aria-describedby`, and focus moves to the first problem.
- The progress sentence is real text, read in order with the rest of the note.
- Every new colour pair (including the coins against the jar and note) is measured against WCAG AA.

## Testing

**Automated, test first:**

- `savingsPlan`: the goal with all three costs; `left` never negative; `percent` rounded down and capped at 100; `percent` 100 for a zero goal; `done`; per-week, per-fortnight and per-month amounts rounded up from whole periods; exactly 7, 14 and 30 days; fewer than 7 days (no per-period amounts); trip starting today.
- `validateSavings`: valid values; missing fields as 0; negative, fractional, text and over-limit values rejected, each keyed by its field; a body that isn't an object.

**Real-browser checklist:** type amounts and watch the jar and figures change; save, reload and reopen; reach the goal; keyboard only; errors beside boxes; the note hidden on past and current trips; phone width.

The existing 46 tests must keep passing.

## Going live

Migration `0002` must be applied to the live database **before** deploying, as with `0001`.

## Not in this version

- A history of each deposit.
- A savings tag on the postcards.
- Extra cost lines beyond the three boxes.

## Who writes what

As before: Claude builds each task and pauses for my review before every commit.
