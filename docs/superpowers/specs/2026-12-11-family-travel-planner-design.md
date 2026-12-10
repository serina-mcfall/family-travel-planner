# Family Travel Planner — Design

**Date:** 2026-12-11
**Status:** Approved in brainstorming, awaiting implementation plan
**Hosting:** Cloudflare Workers

## Purpose

A private web page where my family enters a destination, dates, budget and who is coming, and Claude writes a day-by-day itinerary that respects everyone's ages, dietary needs, access needs and interests, with a rough cost for each activity.

It is for my family and a few family friends. It is not a public product.

**On the word "agent":** this is one well-made request to Claude per trip, not an agent loop. The Worker sends the trip and the travellers; Claude sends back one itinerary. That keeps it simpler, cheaper and easier to debug.

## Scope

**In the first version**

- **Generate an itinerary** from a trip request.
- **Family profiles**, saved once and reused for every plan.
- **Budget estimate**: a cost per activity, with day and trip totals added up in code.

**Later**

- Saving and revisiting trips.

**Not planned**

- Public sign-up or user accounts.
- Chat-style refinement of a plan.
- Packing lists.
- Live prices or bookings.
- Currencies other than NZD.

## Decisions

| Decision | Choice | Why |
|---|---|---|
| Planner type | AI-generated with Claude | The core idea of the project |
| Users | Family and friends behind Cloudflare Access | No login code to write; strangers can't spend API credit |
| Language | TypeScript for the Worker and the page | One language end to end; matches the bootcamp stack |
| Front end | Plain HTML, CSS and TS, no framework | Two screens and a form; React would add weight without benefit |
| Storage | Cloudflare KV, one key | A handful of profiles is one small JSON list |
| Claude output | Structured JSON against a schema | Reliable totals, full control of styling |
| Model | `claude-opus-5-5` | Current recommended default |
| Currency | NZD only | One fewer thing to get wrong |

## Architecture

```
Browser
   │
Cloudflare Access          approved emails only (dashboard setup, no code)
   │
One Cloudflare Worker
   ├── static assets       the page: Family screen, Plan a trip screen
   └── API (Worker runs first for /api/*)
         GET  /api/profiles   read the family list
         PUT  /api/profiles   replace the family list
         POST /api/plan       generate an itinerary
   │                     │
KV namespace FAMILY      Claude API
key "profiles"           key stored as a Worker secret
```

Each unit has one job:

| Unit | Job | Depends on |
|---|---|---|
| Cloudflare Access | Decide who can reach the site | Cloudflare dashboard |
| Page | Edit profiles, submit a trip, show day cards and totals | The three API routes |
| Worker API | Validate input, read and write KV, call Claude | KV, Claude API, the secret |
| Pure helpers | Validation, age in the trip year, cost totals | Nothing |

The Claude API key exists only as a Worker secret. It never appears in the page, the repository or any log.

## Data shapes

### Profile (stored in KV)

| Field | Type | Notes |
|---|---|---|
| `id` | string | Unique, e.g. `p_7f3a` |
| `name` | string | Required |
| `birthYear` | number | Required. Age is worked out from the trip's year, so it never goes stale. Without a full birth date the age can be one year out, which is close enough for planning. |
| `dietary` | string | Optional free text |
| `access` | string | Optional free text |
| `interests` | string | Optional free text |

All profiles are stored as one JSON array under the KV key `"profiles"`. `PUT /api/profiles` replaces the whole array.

### TripRequest (page → Worker)

| Field | Type | Notes |
|---|---|---|
| `destination` | string | Required, not blank |
| `startDate` | string | `YYYY-MM-DD` |
| `endDate` | string | `YYYY-MM-DD`, on or after `startDate` |
| `travellerIds` | string[] | At least one; each must exist in KV |
| `budgetLevel` | `"budget"` \| `"mid"` \| `"splurge"` | Required |
| `notes` | string | Optional, e.g. "we'll have a car" |

### Itinerary (Claude → Worker → page)

This is the schema Claude must fill in:

```
Itinerary
  title          string
  summary        string, 2–3 sentences
  days[]
    date         string, YYYY-MM-DD
    theme        string
    activities[]
      time            string, HH:MM
      title           string
      description     string
      familyNotes     string, how it suits these travellers
      estimatedCost   number, NZD, for the WHOLE group
  tips[]         string
```

- **No totals in the schema.** The page adds up day totals and the trip total from `estimatedCost`.
- **`estimatedCost` is always for the whole group, never per person.** The standing prompt states this rule.
- **Costs are estimates, not live prices.** The page says so: "Rough guide, check before booking."

## Data flow: generating a plan

1. The page sends a `TripRequest` to `POST /api/plan`.
2. The Worker validates it. On failure it returns 400 with a message per field.
3. The Worker reads `"profiles"` from KV and selects the travellers.
4. The Worker works out each traveller's approximate age as the year of `startDate` minus `birthYear`, and describes it to Claude as "about N".
5. The Worker builds the prompt:
   - **Standing rules** (the same every time): costs are NZD for the whole group; respect every dietary and access note; pace each day for the youngest and oldest traveller.
   - **This trip:** destination, dates, budget level, travellers with ages and notes, and free-text notes.
6. The Worker calls Claude with the itinerary schema as structured output.
7. The Worker checks Claude's stop reason. A refusal, a truncated answer or an API error becomes a 502.
8. The Worker returns the itinerary JSON.
9. The page adds up the costs and renders the day cards.

### Validation rules

| Rule | Why |
|---|---|
| `destination` is not blank | Nothing to plan otherwise |
| `endDate` is on or after `startDate` | Catches swapped dates |
| The trip is 14 days or fewer | Longer trips mean very long answers, slow waits and higher cost |
| At least one traveller, and every ID exists | Stops plans for deleted profiles |

## Error handling

| Situation | What the person sees |
|---|---|
| A validation rule fails | The message appears next to the field that caused it |
| No profiles exist yet | "Add your family first," with a link to the Family screen |
| Claude refuses, gets cut off, or the call fails | "Couldn't create a plan this time, please try again." Details are logged in the Worker only. |
| Planning takes 20–40 seconds | A "Planning your trip…" state; the submit button is disabled until the request finishes |

**Known limitation:** if two people save profiles at the same moment, the last save wins. This is accepted for family use.

## Privacy

Profiles hold health-related details such as allergies and access needs. They are stored in KV behind Cloudflare Access and sent to Claude only when a plan is generated. This is a deliberate choice for private family use.

## Accessibility

Every item is a first-version requirement.

- **Navigation:** a plain `<nav>` with two links, Family and Plan a trip. No custom tab widget.
- **Forms:** every input has a `<label>`. A field that fails validation gets `aria-invalid="true"` and its message is linked with `aria-describedby`. Focus moves to the first invalid field.
- **Waiting:** "Planning your trip…" is announced through an `aria-live="polite"` region. When the plan arrives, focus moves to the itinerary heading.
- **Deleting a profile:** a native `<dialog>` opened with `showModal()`. On cancel, focus returns to the Delete button. On confirm, focus moves to the Family list heading.
- **Everywhere:** visible `:focus-visible` styles on every control. Costs and warnings never rely on colour alone. Any animation is turned off under `prefers-reduced-motion`.

## Testing

**Automated, with Vitest:** pure functions only.

- `validateTripRequest`: each rule passes and fails.
- `ageInTripYear`: including a trip that starts in December and ends in January, where the start year is used.
- `sumCosts`: day totals and the trip total.

**Not automated:** the real Claude call. Each run costs money and the output varies.

**Manual checklist before calling the first version done:**

1. Generate one real plan end to end.
2. Tab through every screen without a mouse.
3. Do one screen-reader pass.
4. Break each validation rule and confirm its message appears.

## Who writes what

I type the application code myself. Claude can set up tooling and configuration and explain the structure in chat, but it does not write code into the files unless I ask for that explicitly.
