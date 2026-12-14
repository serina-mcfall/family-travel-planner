import type { Picture } from '../../../shared/types'
import anywhere from '../../assets/dreams/anywhere.webp'
import beach from '../../assets/dreams/beach.webp'
import castle from '../../assets/dreams/castle.webp'
import city from '../../assets/dreams/city.webp'
import forest from '../../assets/dreams/forest.webp'
import mountains from '../../assets/dreams/mountains.webp'
import themePark from '../../assets/dreams/theme-park.webp'
import wildlife from '../../assets/dreams/wildlife.webp'

// The word and painting for each picture. Importing an image gives its URL;
// Vite adds a fingerprint to the file name so browsers never show an old copy.
// Record<Picture, ...> makes TypeScript insist every picture has an entry.
export const PICTURE_INFO: Record<Picture, { label: string; src: string }> = {
  mountains: { label: 'Mountains', src: mountains },
  beach: { label: 'Beach', src: beach },
  city: { label: 'City', src: city },
  forest: { label: 'Forest', src: forest },
  castle: { label: 'Castle', src: castle },
  wildlife: { label: 'Wildlife', src: wildlife },
  'theme-park': { label: 'Theme park', src: themePark },
  anywhere: { label: 'Anywhere', src: anywhere },
}
