# Family Travel Planner — Our Map

**Date:** 2026-12-17
**Status:** Approved in brainstorming, awaiting implementation plan
**Branch:** `our-map`
**Builds on:** the earlier specs in this folder, which stay in force

## Purpose

A painted world map where the family's places are marked with tacks, like a cork-board map on the wall. Tacks appear by themselves after trips and dreams come true, and anyone can add places they went before the app existed.

## Decisions

| Decision | Choice | Why |
|---|---|---|
| Which places get tacks | **Automatic** (past saved trips, dreams come true) **plus your own** | The map fills itself in, and older trips can still be added |
| Adding your own | **Type the place, pick from matches** | Works by keyboard and screen reader; precise even for small towns |
| A tack's note | **Place, when, who**, and a link to its trip or dream | Every tack tells a small story |
| Country names | **Bigger countries always, plus every visited country**; smaller ones appear when zoomed | Looks like an atlas without clutter |
| Zoom | **+ / − buttons, dragging, pinch, and keys** | The natural way to explore; spreads out crowded tacks |
| Where it lives | **Its own signpost, "Our map"**, at `#map` | A map needs room |
| Map library | **Leaflet**, showing Serina's painting as the only layer | Tested zoom, pinch, drag and keyboard support; no outside map tiles |
| Place search | **Open-Meteo geocoding, through the Worker**, remembered per place name | Free, no key; browsers never call it directly; each name looked up once |

## The painted map

- Made by Serina with ChatGPT: an equirectangular (plate carrée) world map, 2400 × 1200, centred on 0° longitude, no text.
- **Checked for accuracy on 2026-12-17:** 12 cities (Wellington, Auckland, Sydney, London, Rome, Cape Town, New York, Rio, Tokyo, Honolulu, Reykjavík, Singapore) plotted by their true coordinates all landed in the right place.
- Stored as `src/client/assets/map/world-map.webp` (the 179 KB WebP Serina exported).
- Position on the map from coordinates: `x = (lon + 180) / 360 × 2400`, `y = (90 − lat) / 180 × 1200` (y measured from the top).
- Tack pictures from ChatGPT, if made, go in the same folder; until then the app draws simple tacks.

## Data

Migration `0004_create_places_and_tacks.sql`:

```sql
-- Where a place name is on the map. Looked up once, then remembered.
CREATE TABLE places (
  name_key     TEXT PRIMARY KEY,   -- the place name, trimmed, lower-cased, single-spaced
  label        TEXT NOT NULL,      -- e.g. 'Wellington, New Zealand'
  lat          REAL NOT NULL,
  lon          REAL NOT NULL,
  country      TEXT NOT NULL DEFAULT '',
  country_code TEXT NOT NULL DEFAULT '',  -- ISO 3166-1 alpha-2, e.g. 'NZ'
  chosen       INTEGER NOT NULL DEFAULT 0, -- 1 when a person picked it via "Wrong spot?"
  updated_at   TEXT NOT NULL
);

-- Places added by hand on the map.
CREATE TABLE tacks (
  id           TEXT PRIMARY KEY,   -- 'k_' + 8 characters
  label        TEXT NOT NULL,
  lat          REAL NOT NULL,
  lon          REAL NOT NULL,
  country      TEXT NOT NULL DEFAULT '',
  country_code TEXT NOT NULL DEFAULT '',
  went_month   TEXT,               -- 'YYYY-MM', or NULL if not given
  who          TEXT NOT NULL DEFAULT '[]', -- JSON array of Family ids
  created_at   TEXT NOT NULL
);
```

Shared types:

```ts
export interface PlaceMatch {
  label: string        // 'Banff, Alberta, Canada'
  lat: number
  lon: number
  country: string
  countryCode: string
}

export interface TackInput {
  place: PlaceMatch
  wentMonth: string | null   // 'YYYY-MM'
  whoIds: string[]
}

export interface MapTack {
  kind: 'trip' | 'dream' | 'own'
  id: string                 // the trip, dream or tack id
  name: string               // the name as entered (trip destination, dream place, tack label)
  label: string              // the matched place's label
  lat: number
  lon: number
  country: string
  countryCode: string
  wentMonth: string | null
  names: string[]            // who went, as names
  whoIds: string[]           // own tacks only, for editing; [] otherwise
}

export interface UnplacedName { kind: 'trip' | 'dream'; id: string; name: string }
```

**Building the tack list** is a pure function, `buildMapTacks(trips, dreams, tacks, places, profiles, today)`:

- **Trip tacks:** saved trips whose end date is before today (the same rule as Memories). `wentMonth` is the start date's month; names are the trip's traveller snapshot.
- **Dream tacks:** dreams with `wentOn`. `wentMonth` is that month; names come from Family, as on the polaroids.
- **Own tacks:** as stored; names from Family (removed people drop off).
- A trip or dream whose name has no row in `places` goes into `unplaced` instead.

## API

| Route | Request | Response |
|---|---|---|
| `GET /api/map` | | `200 { tacks: MapTack[], unplaced: UnplacedName[] }` |
| `GET /api/places/search?q=…` | `q`: 2–80 characters | `200 { places: PlaceMatch[] }` (up to 5), `400`, or `502` |
| `POST /api/tacks` | `TackInput` | `201 { tack }` or `400 { errors }` |
| `PUT /api/tacks/:id` | `TackInput` | `200 { tack }`, `400` or `404` |
| `DELETE /api/tacks/:id` | | `204` or `404` |
| `PUT /api/places` | `{ name, place: PlaceMatch }` | `200 { place }` or `400` — "Wrong spot?" for a trip or dream name |

- **Looking up places for `GET /api/map`:** names without a `places` row are searched (best match stored, `chosen = 0`), **at most 5 per request** so the map always loads quickly; any left over show as unplaced and are looked up on the next visit. A lookup that finds nothing leaves the name unplaced.
- A `chosen = 1` row is never replaced by an automatic lookup.
- The Open-Meteo address, parameters and terms are checked in its documentation when the plan is written.
- `:id` matches only letters, digits, `_` and `-`. Every SQL value goes through `.bind()`.

**Validation at the boundary** (pure functions):

| Field | Rule | Message |
|---|---|---|
| `q` | trimmed, 2–80 characters | "Please type at least two letters of the place." |
| `place.label` | trimmed, 1–120 characters | "Please choose a place from the list." |
| `place.lat` / `place.lon` | numbers within −90…90 / −180…180 | "Please choose a place from the list." (key `place`) |
| `place.countryCode` | empty or two letters | "Please choose a place from the list." (key `place`) |
| `wentMonth` | `null`, or a real `YYYY-MM` from 1900 up to this month | "Please choose a month and year that have happened." |
| `whoIds` | up to 20 strings of 1–40 characters; duplicates removed; missing is `[]` | "Please choose people from your Family list." |
| `name` (for `PUT /api/places`) | trimmed, 1–80 characters | "Please give the place name to fix." |

## Country names

- A small, committed data file of every country's **label point** and **size rank**, made once from **Natural Earth** (public domain) by a script, like the dream paintings.
- Shown on the map in Caveat handwriting, in plum: **bigger countries always**, **visited countries always** (any `countryCode` among the tacks), and the rest from a closer zoom level.
- The names are decoration over the list below, so they're hidden from screen readers.

## The "Our map" screen

1. **Banner:** "Our map".
2. **Add a tack** (a paper note): **Where did you go?** with a **Find** button, matches as radio choices ("Banff, Alberta, Canada"); **When?** optional month and year; **Who went?** Family checkboxes; **Save tack**. Editing reuses the form, headed "Edit Banff", with **Cancel**.
3. **The map:** the painting in Leaflet, with **+ / −** buttons, dragging, pinch, and arrow and **+ / −** keys when focused. Pink tacks for trips and own tacks, gold for dreams come true. A tack opens a paper note with the place, when ("July 2025", or nothing if unknown), who went, and **Open the trip** / **See the dream** (trip and dream tacks) or **Edit** / **Delete** (own tacks), plus **Wrong spot? Choose the place** for trip and dream tacks.
4. **Places we've been:** every tack as a list grouped by country (alphabetical), each with its details, its links or Edit / Delete, and **Show on map** (zooms to it and opens its note). Unplaced names appear first: "Not on the map yet: 'Grandma's'. **Choose the place**".
5. A small credit under the map: "Place search by Open-Meteo."

With no tacks: "No tacks yet. Add a place you've been, or they'll appear here after your trips."

**Wrong spot? / Choose the place** opens the same place search, filled in with the name; choosing a match saves it with `PUT /api/places` and moves the tack.

## Errors

| Cause | Message |
|---|---|
| No matches | "No places found for '…'. Check the spelling, or try adding the country." |
| Search unavailable | "Couldn't search for places right now. Please try again." |
| Map can't load | "Couldn't load your map. Please reload the page." |
| Save, edit, delete or fix fails | A message beside that control; the control works again |

## Accessibility

Everything in the earlier specs still applies. In addition:

- The map is one labelled region ("Map of places we've been") that keyboards can enter; Leaflet's keyboard panning and zooming stay on.
- Every tack is a focusable control named "Place, Month Year" (or just the place). Opening its note moves focus into the note; **Escape** closes it and returns focus to the tack.
- The **Places we've been** list carries everything the map shows; country names on the map are `aria-hidden`.
- **Show on map** moves focus to the opened note.
- Under `prefers-reduced-motion: reduce`, Leaflet's zoom and pan animations are off.
- Every new colour pair is measured, including plum handwriting on the painted land and sea.
- Delete uses the shared confirm dialog ("Delete the Banff tack? This can't be undone.").

## Testing

**Automated, test first:** the name key (trimming, case, spaces); `validateTack`; `validateSearch`; `validatePlaceFix`; `buildMapTacks` (past and future trips, dreams with and without `wentOn`, own tacks, removed Family members, unplaced names, chosen places); the Open-Meteo connector against a fake `fetch` (good reply, no results, error status, network failure).

**curl:** every route, with bad input, a missing tack and a malformed id.

**Real-browser checklist:** add (search, pick, save), edit, cancel, delete; Wrong spot?; unplaced names; zoom by buttons, keys and pinch (touch emulation); notes open and close with focus; the list and Show on map; country names at two zoom levels; keyboard only; reduced motion; phone width; contrast.

The existing 116 tests must keep passing.

## Going live

Migration `0004` is applied to the live database **before** deploying. Then merge, deploy, push, and check that every route, including `/api/map`, still redirects to sign-in.

## Not in this version

- Photos in notes.
- Travel statistics.
- Lines joining a trip's stops.
- Sharing the map outside the family.

## Who writes what

As before: Claude builds each task and pauses for Serina's review before every commit.
