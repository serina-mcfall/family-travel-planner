# Family Travel Planner

A private web app where my family describes a trip (where, when, who's coming and the budget) and Claude writes a day-by-day itinerary that fits everyone's ages, dietary needs, access needs and interests, with an estimated cost for each activity.

It's built for my family and a few friends, behind Cloudflare Access. It has a golden-hour scrapbook look: signpost navigation, a sunset banner, taped paper notes and highlighter tags.

## What it does

- **Family:** save each person once, with their birth year, dietary needs, access needs and interests.
- **Plan a trip:** choose a destination, dates (up to 14 days), travellers and a budget level. Claude returns a structured itinerary in about half a minute.
- **Costs:** each activity has a rough cost for the whole group in NZD. Day and trip totals are added up in code, never by the AI.
- **Saved trips:** keep the plans you like as postcards, under *Coming up* (with a countdown) and *Memories*. Open one to see every day again, or delete it.
- **Savings planner:** on a trip that hasn't started yet, add travel, accommodation and spending money, and how much is already saved. A jar fills with coins, and the note shows how much to put aside each week, fortnight and month.
- **Dream places:** a family wishlist of places to visit one day, each a taped polaroid with a painting, why we want to go and who's dreaming of it. *Plan this trip* fills in the Plan form; *We went!* moves a dream to *Dreams come true*.

## How it's built

| Part | Tools |
|---|---|
| Page | React 19, Vite, CSS Modules, self-hosted Caveat font, Tabler icons |
| API | One Cloudflare Worker: `GET`/`PUT /api/profiles`, `POST /api/plan`, and `GET`/`POST /api/trips`, `GET`/`DELETE /api/trips/:id`, `PUT /api/trips/:id/savings`, and `GET`/`POST /api/dreams`, `PUT`/`DELETE /api/dreams/:id`, `PUT /api/dreams/:id/went` |
| Storage | Cloudflare KV for the family list; Cloudflare D1 (SQL) for saved trips, their savings and dream places, created by the migrations in `migrations/` |
| AI | Claude (`claude-opus-5-5`) through the Anthropic SDK, with a Zod schema for structured output |
| Access | Cloudflare Access in front of every URL |
| Tests | Vitest, for validation, ages, cost totals, trip countdowns, savings amounts and dream places |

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

4. Run the Worker and the page in two terminals:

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

Before deploying a new migration, apply it to the live database first:

```bash
npx wrangler d1 migrations apply DB --remote
```

The live key is stored as a Worker secret with `npx wrangler secret put ANTHROPIC_API_KEY`, never in a file.
