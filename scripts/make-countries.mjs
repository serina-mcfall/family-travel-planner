// Run once: node scripts/make-countries.mjs <path to ne_50m_admin_0_countries.geojson>
// Turns Natural Earth's country file into the small list the map uses for its labels.
import { readFileSync, writeFileSync } from 'node:fs'

const path = process.argv[2]
if (!path) {
  console.error('Usage: node scripts/make-countries.mjs <path to ne_50m_admin_0_countries.geojson>')
  process.exit(1)
}

const round = (n) => Math.round(n * 1000) / 1000
const { features } = JSON.parse(readFileSync(path, 'utf8'))

const countries = features
  .map(({ properties: p }) => ({
    code: p.ISO_A2_EH,
    name: p.NAME,
    lat: round(p.LABEL_Y),
    lon: round(p.LABEL_X),
    rank: p.LABELRANK,
  }))
  .filter((c) => c.code !== '-99')
  // A few territories share their country's code (AU three times); keep the main one, which has the lowest rank.
  .sort((a, b) => a.rank - b.rank)
  .filter((c, i, all) => all.findIndex((d) => d.code === c.code) === i)
  .sort((a, b) => a.name.localeCompare(b.name))

writeFileSync(new URL('../src/shared/countries.json', import.meta.url), JSON.stringify(countries) + '\n')
console.log(`Wrote ${countries.length} countries`)
