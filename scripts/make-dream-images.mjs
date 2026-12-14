// Run once: node scripts/make-dream-images.mjs <folder of <picture>.png>
// Writes small WebP copies of the dream paintings that the page can load quickly.
import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const PICTURES = ['mountains', 'beach', 'city', 'forest', 'castle', 'wildlife', 'theme-park', 'anywhere']
const from = process.argv[2]
if (!from) {
  console.error('Usage: node scripts/make-dream-images.mjs <folder>')
  process.exit(1)
}

const to = 'src/client/assets/dreams'
await mkdir(to, { recursive: true })
for (const picture of PICTURES) {
  const info = await sharp(join(from, `${picture}.png`))
    .resize(800, 600, { fit: 'cover' })
    .webp({ quality: 78 })
    .toFile(join(to, `${picture}.webp`))
  console.log(`${picture}.webp ${Math.round(info.size / 1024)} KB`)
}
