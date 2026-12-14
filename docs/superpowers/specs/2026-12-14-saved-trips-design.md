# Family Travel Planner — Saved Trips

**Date:** 2026-12-14
**Status:** Approved in brainstorming, awaiting implementation plan
**Branch:** `saved-trips`
**Builds on:** [the first design](2026-12-11-family-travel-planner-design.md) and [the React redesign](2026-12-14-react-redesign-design.md), which stay in force

## Purpose

Plans disappear when you plan again or close the page. Saved trips lets my family keep the plans we choose, find the next trip quickly, and look back on past ones like a memory book.

## Decisions

| Decision | Choice | Why |
|---|---|---|
| When a trip is saved | Only when I press **Save this trip** | The list stays a collection of trips we want, not a pile of drafts |
| What you can do with a saved trip | Open it and delete it | Small first version; notes and booking ticks come later |
| List order | **Coming up** (soonest first), then **Memories** (most recent first) | The next trip is what we're usually looking for |
| Card style | A postcard: destination, stamp, dates, countdown tag, travellers, total | Most information at a glance, in the scrapbook style |
| Storage | Cloudflare D1, one `trips` table | A saved trip appears straight away, and later features fit as new columns or tables |

**Why not KV:** Cloudflare documents KV as eventually consistent, so a newly saved trip could take up to about a minute to appear in the list in another location. D1 reads see writes immediately. The family list stays in KV, unchanged.

## Data

One row per saved trip in a new D1 database, binding `DB`:

```sql
CREATE TABLE trips (
  id           TEXT PRIMARY KEY,   -- "t_" + 8 random characters
  destination  TEXT NOT NULL,
  start_date   TEXT NOT NULL,      -- YYYY-MM-DD
  end_date     TEXT NOT NULL,      -- YYYY-MM-DD
  budget_level TEXT NOT NULL,      -- budget | mid | splurge
  notes        TEXT,               -- optional, as entered when planning
  travellers   TEXT NOT NULL,      -- JSON: [{ "id": "p_…", "name": "Grandma Jo" }]
  itinerary    TEXT NOT NULL,      -- JSON: the Itinerary exactly as Claude returned it
  saved_at     TEXT NOT NULL       -- ISO timestamp
);
```

- **Traveller names are copied at save time.** If someone is later removed from Family, a past trip still names them.
- **Totals are not stored.** They are worked out with `sumCosts` whenever a trip is shown, so the maths always comes from code.
- The table is created by a Wrangler migration file, committed to the repository.

## API

| Route | Request | Response |
|---|---|---|
| `POST /api/trips` | `{ trip: TripRequest, itinerary: Itinerary }` | `201 { id }`, or `400 { errors }` |
| `GET /api/trips` | none | `200 { trips: TripSummary[] }`, ordered by `start_date` |
| `GET /api/trips/:id` | none | `200 { trip: SavedTrip }`, or `404` |
| `DELETE /api/trips/:id` | none | `204`, or `404` |

`TripSummary` is `{ id, destination, startDate, endDate, travellerCount, total, savedAt }`, with `total` from `sumCosts`.

**Validation at the boundary** (`validateSavedTrip`, a pure function):

- the trip passes the same rules as `validateTripRequest`, with the traveller ids it names
- every named traveller exists in the family list at the moment of saving
- the itinerary passes `ItinerarySchema`
- the body is an object with both parts

## Screens

### Saving, on the Plan screen

- A **Save this trip** button under a finished plan.
- While saving, the button is disabled so a double tap can't save twice.
- Once saved, it reads **Saved ✓**, with an **Open in Saved trips** link, and "Saved to your trips" is announced. Focus stays on the button.
- Planning again resets it for the new plan.

### The Saved trips screen (`#trips`)

- A third signpost in the sidebar: **Saved trips**.
- A sunset banner titled **Our trips**.
- Two headings, **Coming up** and **Memories**, each over a grid of postcards. A heading is left out when its group is empty.
- Each postcard is one link to the trip, plus a separate **Delete** button whose accessible name includes the destination ("Delete the Napier trip").
- With no saved trips: "No saved trips yet. Plan one and press Save this trip.", with a link to `#plan`.

### Opening a trip (`#trips/<id>`)

- The banner shows the destination, with the dates and number of travellers as its subtitle.
- The days, tips and total reuse `DayCard`, `TipsNote` and `TotalNote`.
- An **← All trips** link at the top and **Delete this trip** at the bottom.
- The browser's Back button returns to the list, because the trip id is in the address.

### Coming up or Memories

Decided on the person's device with their local date (`tripTiming`, a pure function):

- **Coming up** until the trip's last day is over. Countdown tags: "now" (today is between the first and last day), "tomorrow", "in N days" (up to 13), "in N weeks" (14 days or more, rounded down).
- **Memories** once the last day has passed.

### Deleting

`DeleteDialog` is made general: it takes the message to show instead of a `Profile`, so the same component asks "Delete Grandma Jo?" and "Delete the Napier trip?". Cancel stays the default.

- Deleting from the list: focus moves to the **Our trips** heading.
- Deleting from inside a trip: back to the list, with focus on its heading.

## Errors

| Situation | What the person sees |
|---|---|
| Saving fails | "Couldn't save this trip. Please try again." beside the button; the button works again |
| The list won't load | "Couldn't load your trips. Please reload the page." |
| The address names a trip that no longer exists | "That trip isn't here any more.", with a link to all trips |
| Deleting fails | An error message, and focus back on the Delete button |

## Accessibility

Everything in the earlier specs still applies. In addition:

- Each postcard is a real link whose text gives the destination, dates, countdown, travellers and total.
- The stamp and doodles are `aria-hidden`; the countdown is text, not colour alone; tilts are visual only.
- **Coming up** and **Memories** are real headings.
- Focus: opening a trip moves it to the banner heading; **← All trips** moves it to the list heading; saving leaves it on the Save button, whose new label is announced.
- Every new colour pair is measured against WCAG AA before it ships.

## Testing

**Automated, test first:**

- `validateSavedTrip`: a valid save passes; a missing itinerary, an itinerary of the wrong shape, an unknown traveller, bad dates and a non-object body are each rejected.
- `tripTiming`: Coming up versus Memories, and each countdown wording, including a trip that ends today (still Coming up, tag "now") and one that ended yesterday (Memories).

**Real-browser checklist:** save a trip, see it in the list, open it, use Back, delete from the list and from inside a trip, keyboard only, and phone width.

The existing 29 tests must keep passing.

## Not in this version

- Notes on a saved trip.
- Ticking off bookings.
- Editing a saved trip (plan again and save the new one instead).
- Sharing a single trip outside the family.

## Who writes what

As with the redesign: Claude builds each task and pauses for my review before every commit.
