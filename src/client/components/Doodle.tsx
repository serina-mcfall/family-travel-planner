import {
  IconButterfly,
  IconCamera,
  IconCloud,
  IconCompass,
  IconFlower,
  IconHeart,
  IconLeaf,
  IconMap2,
  IconPlane,
  IconPrinter,
  IconSparkles,
  IconStar,
  IconSun,
} from '@tabler/icons-react'
import styles from './Doodle.module.css'

// Icons stand in for doodles for now. Swapping in Serina's own art later
// only means changing this one file.
const ICONS = {
  butterfly: IconButterfly,
  heart: IconHeart,
  sparkles: IconSparkles,
  flower: IconFlower,
  camera: IconCamera,
  compass: IconCompass,
  cloud: IconCloud,
  sun: IconSun,
  plane: IconPlane,
  printer: IconPrinter,
  star: IconStar,
  leaf: IconLeaf,
  map: IconMap2,
}

export type DoodleName = keyof typeof ICONS

// Decoration only: aria-hidden, so screen readers skip it.
export function Doodle({
  name,
  size = 20,
  tilt = 0,
  className,
}: {
  name: DoodleName
  size?: number
  tilt?: number
  className?: string
}) {
  const Icon = ICONS[name]
  return (
    <Icon
      aria-hidden="true"
      focusable="false"
      size={size}
      stroke={1.75}
      className={className ? `${styles.doodle} ${className}` : styles.doodle}
      style={{ transform: `rotate(${tilt}deg)` }}
    />
  )
}
