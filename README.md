# Family Travel Planner

A private web app where my family describes a trip (where, when, who's coming and the budget) and an AI writes a day-by-day itinerary that fits everyone's ages, dietary needs, access needs and interests, with an estimated cost for each activity.

It's built for my family and a few friends, behind Cloudflare Access. It has a golden-hour scrapbook look: signpost navigation, a sunset banner, taped paper notes and highlighter tags.

## What it does

- **Family:** save each person once, with their birth year, dietary needs, access needs and interests.
- **Plan a trip:** choose a destination, dates (up to 14 days), travellers and a budget level. The AI returns a structured itinerary in about half a minute.
- **Costs:** each activity has a rough cost for the whole group in NZD. Day and trip totals are added up in code, never by the AI.
- **Saved trips:** keep the plans you like as postcards, under *Coming up* (with a countdown) and *Memories*. Open one to see every day again, or delete it.
- **Savings planner:** on a trip that hasn't started yet, add travel, accommodation and spending money, and how much is already saved. A jar fills with coins, and the note shows how much to put aside each week, fortnight and month.
- **Dream places:** a family wishlist of places to visit one day, each a taped polaroid with a painting, why we want to go and who's dreaming of it. *Plan this trip* fills in the Plan form; *We went!* moves a dream to *Dreams come true*.
- **Our map:** a painted world map with a tack for everywhere the family has been. Past trips and dreams come true get tacks on their own; you can add more by searching for a place. Each tack opens a note with when and who went. *Wrong spot?* moves a tack that landed in the wrong Queenstown. *Places we've been* lists every tack by country.
- **Bring your own AI:** each person plans with their own Claude, ChatGPT, Gemini or OpenRouter key, chosen in the *Your AI* note on the Plan screen. The key is kept only in that person's browser and is never stored by the app. Only the owner can plan with the family Claude key.

## How it's built

| Part | Tools |
|---|---|
| Page | React 19, Vite, CSS Modules, self-hosted Caveat font, Tabler icons |
| API | One Cloudflare Worker: `GET`/`PUT /api/profiles`, `POST /api/plan`, `GET /api/me`, and `GET`/`POST /api/trips`, `GET`/`DELETE /api/trips/:id`, `PUT /api/trips/:id/savings`, and `GET`/`POST /api/dreams`, `PUT`/`DELETE /api/dreams/:id`, `PUT /api/dreams/:id/went`, and `GET /api/map`, `GET /api/places/search`, `PUT /api/places`, `POST /api/tacks`, `PUT`/`DELETE /api/tacks/:id` |
| Storage | Cloudflare KV for the family list; Cloudflare D1 (SQL) for saved trips, their savings, dream places, map tacks and remembered places, created by the migrations in `migrations/` |
| Map | Leaflet showing one painted image (no map tiles); place search by [Open-Meteo](https://open-meteo.com/) (free for non-commercial use, credited under the map); country names from [Natural Earth](https://www.naturalearthdata.com/) (public domain) |
| AI | Claude through the Anthropic SDK, or ChatGPT, Gemini and OpenRouter through one ChatGPT-style connector; every reply is checked against the same Zod itinerary schema |
| Access | Cloudflare Access in front of every URL; the Worker verifies Access's signed token (with `jose`) to recognise the owner |
| Tests | Vitest, for validation, ages, cost totals, trip countdowns, savings amounts, dream places, the owner check, the AI connectors, the plan route, the place search and building the map's tacks |

Design notes and build plans live in [`docs/superpowers/`](docs/superpowers/).

## Accessibility

Accessibility is a requirement, not polish:

- every control is reachable and usable by keyboard, with a visible focus ring
- focus moves to the right place after switching screens, saving, deleting and planning
- form errors sit beside their fields and are linked for screen readers
- the delete confirmation is a native modal `<dialog>`
- doodles are hidden from screen readers; handwriting is used only for headings
- the paper-plane and savings-jar animations stop when "reduce motion" is turned on
- the savings jar and the dream paintings are decoration; the words beside them say the same thing
- every map tack is a named button that opens its note by keyboard (Escape closes it and returns focus); *Places we've been* lists everything the map shows, and the country names are hidden from screen readers
- every text and background colour pair is measured against WCAG AA

## Running it locally

You need Node.js (built with version 24) and a Claude API key from the [Claude Console](https://console.anthropic.com).

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create the local saved-trips tables:

   ```bash
   npx wrangler d1 migrations apply DB --local
   ```

3. Save your key to `.dev.vars.local` (git ignores it). This command hides the key as you paste it:

   ```bash
   umask 077 && printf 'Paste your Claude key, then press Enter: ' && read -rs KEY && printf 'ANTHROPIC_API_KEY=%s\n' "$KEY" > .dev.vars.local && unset KEY && echo
   ```

4. Run the Worker and the page in two terminals. `dev:api` treats you as the owner (it passes `DEV_TREAT_AS_OWNER`), so planning uses the key from step 3:

   ```bash
   npm run dev:api
   ```

   ```bash
   npm run dev:web
   ```

5. Open the address Vite prints (usually `http://localhost:5173`). The page reloads as you save.

## Other commands

| Command | What it does |
|---|---|
| `npm test` | Runs the tests |
| `npm run typecheck` | Checks the Worker and the page with TypeScript |
| `npm run preview` | Builds the page and serves it through Wrangler, the way Cloudflare will |
| `npm run deploy` | Builds and deploys to Cloudflare |
| `node scripts/make-dream-images.mjs <folder>` | Shrinks the eight dream paintings (`<picture>.png`) into small WebP files in `src/client/assets/dreams/`. Only needed when a painting changes. |
| `node scripts/make-countries.mjs <file>` | Turns Natural Earth's `ne_50m_admin_0_countries.geojson` into `src/shared/countries.json`, the country names on the map. Only needed to update them. |

Before deploying a new migration, apply it to the live database first:

```bash
npx wrangler d1 migrations apply DB --remote
```

The live Worker has three secrets, set with `npx wrangler secret put <NAME>` and never stored in a file:

| Secret | What it is |
|---|---|
| `ANTHROPIC_API_KEY` | The family Claude key, used only for the owner's plans |
| `OWNER_EMAIL` | The owner's email, matched against the signed-in person |
| `ACCESS_AUD` | The Access application's audience tag, used to verify the sign-in token |

Without `OWNER_EMAIL` and `ACCESS_AUD`, nobody counts as the owner, so everyone is asked to add their own AI.
