import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import countries from '../../../shared/countries.json'
import type { MapTack } from '../../../shared/types'
import worldMap from '../../assets/map/world-map.webp'
import { tackKey, tackName } from './tackText'
import styles from './Map.module.css'

// The painting covers the whole world, so a tack's spot is simply [lat, lon].
const WORLD = L.latLngBounds([-90, -180], [90, 180])
// How much closer than the whole world you can zoom. A fourth step blurs the painting.
const ZOOM_STEPS = 3
// Low enough for a phone to fit the whole world (zoom 0 is 360 pixels wide).
const LOWEST_ZOOM = -3
const SHOW_ON_MAP_STEPS = 2 // how much closer "Show on map" goes
// Which countries are named, by how wide the world is drawn: fewer names when
// it's small (a phone), all of them close in. Visited countries are always named.
// Natural Earth's label rank: 2 is the biggest countries, 7 the smallest.
function largestRankNamed(worldWidth: number): number {
  if (worldWidth < 600) return 0
  if (worldWidth < 1200) return 2
  if (worldWidth < 2400) return 4
  return Infinity
}

// Leaflet is a plain-JavaScript library, so it lives outside React: one map is
// made when this appears and removed when it goes. React only draws the open
// note, through a portal, so nothing anyone types is ever turned into HTML.
export function WorldMap({
  tacks,
  openKey,
  onOpenChange,
  showRequest,
  renderNote,
}: {
  tacks: MapTack[]
  openKey: string | null
  onOpenChange: (key: string | null) => void
  showRequest: { key: string; count: number } | null // "Show on map"
  renderNote: (tack: MapTack) => ReactNode
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const popupRef = useRef<L.Popup | null>(null)
  const tackLayerRef = useRef<L.LayerGroup | null>(null)
  const namesRef = useRef<L.LayerGroup | null>(null)
  // Every country name, with its size rank and whether we've been there (always named).
  const labelsRef = useRef<{ marker: L.Marker; rank: number; always: boolean }[]>([])
  const fittedZoomRef = useRef(0)
  const markersRef = useRef(new Map<string, L.Marker>())
  // The open note's home. One for the whole map; Leaflet moves it into the popup.
  const [noteHost] = useState(() => document.createElement('div'))
  // Leaflet's listeners are set up once, so they read the latest values from refs.
  const openKeyRef = useRef(openKey)
  const onOpenChangeRef = useRef(onOpenChange)
  useEffect(() => {
    openKeyRef.current = openKey
    onOpenChangeRef.current = onOpenChange
  })

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

  // Names the countries that suit this zoom: fewer far out, all close in.
  function showNames() {
    const map = mapRef.current
    const names = namesRef.current
    if (!map || !names) return
    // In this map, zoom 0 draws the world 360 pixels wide; each step doubles it.
    const maxRank = largestRankNamed(360 * 2 ** map.getZoom())
    for (const { marker, rank, always } of labelsRef.current) {
      const show = always || rank <= maxRank
      if (show && !names.hasLayer(marker)) names.addLayer(marker)
      if (!show && names.hasLayer(marker)) names.removeLayer(marker)
    }
  }

  function focusNote() {
    noteHost.querySelector<HTMLElement>('[tabindex="-1"]')?.focus()
  }

  // Make the map once.
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const animate = !reducedMotion
    const map = L.map(container, {
      crs: L.CRS.Simple,
      // A little room past the edges, so a note near the top can still be shown in full.
      maxBounds: WORLD.pad(0.25),
      zoomSnap: 0.25,
      minZoom: LOWEST_ZOOM, // fitLimits sets the real limit
      attributionControl: false,
      keyboard: true,
      zoomAnimation: animate,
      fadeAnimation: animate,
      markerZoomAnimation: animate,
      inertia: animate,
    })
    mapRef.current = map

    // Decorative: everything on it is also in the list below.
    L.imageOverlay(worldMap, WORLD, { alt: '', interactive: false }).addTo(map)

    // The closest zoom that shows the whole world, worked out again if the window changes.
    // If it was showing the whole world, it fits the new size too.
    function fitLimits() {
      const wasWhole = map.getZoom() === fittedZoomRef.current
      // Leaflet won't suggest a zoom below the current limit, so lift it first.
      map.setMinZoom(LOWEST_ZOOM)
      const fitted = map.getBoundsZoom(WORLD)
      fittedZoomRef.current = fitted
      map.setMinZoom(fitted)
      map.setMaxZoom(fitted + ZOOM_STEPS)
      if (wasWhole) map.fitBounds(WORLD, { animate: false })
    }
    fitLimits()
    map.fitBounds(WORLD, { animate: false })
    map.on('resize', fitLimits)

    // Country names sit in their own layer, hidden from screen readers:
    // they're decoration, and the list says which countries we've been to.
    const namesPane = map.createPane('countryNames')
    namesPane.style.zIndex = '450' // above the painting, below the tacks
    namesPane.setAttribute('aria-hidden', 'true')
    namesRef.current = L.layerGroup().addTo(map)
    map.on('zoomend', showNames)

    tackLayerRef.current = L.layerGroup().addTo(map)

    const popup = L.popup({
      className: styles.popup,
      offset: L.point(0, -30), // just above the tack's head
      minWidth: 200,
      maxWidth: 280,
      autoPanPadding: L.point(16, 16),
    })
    popupRef.current = popup

    // Escape closes the note. Leaflet only listens for it when the map
    // itself has focus, so the note listens too.
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      map.closePopup()
    }
    noteHost.addEventListener('keydown', closeOnEscape)

    // Closed by Escape, its × button or a click on the map. If focus was in the
    // note (it's gone now), put it back on the tack.
    map.on('popupclose', () => {
      const key = openKeyRef.current
      // The whole popup, so its × counts too.
      const inNote = popup.getElement()?.contains(document.activeElement) ?? false
      const lost = document.activeElement === document.body || inNote
      if (key && lost) markersRef.current.get(key)?.getElement()?.focus()
      onOpenChangeRef.current(null)
    })

    // Cleanup. React's StrictMode runs this once and makes the map again.
    return () => {
      noteHost.removeEventListener('keydown', closeOnEscape)
      map.off('popupclose')
      map.remove()
      mapRef.current = null
    }
    // Made once; later changes arrive through the effects below.
  }, [])

  // The tacks, and the country names (visited countries are always named).
  useEffect(() => {
    const map = mapRef.current
    const tackLayer = tackLayerRef.current
    const names = namesRef.current
    if (!map || !tackLayer || !names) return

    tackLayer.clearLayers()
    markersRef.current.clear()
    for (const tack of tacks) {
      const key = tackKey(tack)
      const marker = L.marker([tack.lat, tack.lon], {
        icon: L.divIcon({
          className: `${styles.tack} ${tack.kind === 'dream' ? styles.gold : styles.pink}`,
          html: '',
          iconSize: [28, 36],
          iconAnchor: [14, 34],
        }),
        keyboard: true,
        riseOnHover: true,
      })
      marker.on('click', () => onOpenChangeRef.current(key))
      marker.addTo(tackLayer)
      // Leaflet makes it a focusable button; this gives it a name and lets
      // Enter and Space open it, like any button.
      const element = marker.getElement()
      element?.setAttribute('aria-label', tackName(tack))
      element?.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        onOpenChangeRef.current(key)
      })
      markersRef.current.set(key, marker)
    }

    const visited = new Set(tacks.map((tack) => tack.countryCode))
    names.clearLayers()
    labelsRef.current = countries.map((country) => {
      // textContent, never HTML.
      const label = document.createElement('span')
      label.textContent = country.name
      const name = L.marker([country.lat, country.lon], {
        icon: L.divIcon({ className: styles.countryName, html: label, iconSize: [0, 0] }),
        interactive: false,
        keyboard: false,
        pane: 'countryNames',
      })
      return { marker: name, rank: country.rank, always: visited.has(country.code) }
    })
    showNames()
    // showNames reads only refs.
  }, [tacks])

  // Open or close the note to match openKey. Focus moves in only when a
  // different tack is opened, not when the tacks are simply reloaded.
  const shownKeyRef = useRef<string | null>(null)
  useEffect(() => {
    const map = mapRef.current
    const popup = popupRef.current
    if (!map || !popup) return
    const marker = openKey ? markersRef.current.get(openKey) : undefined
    if (!marker) {
      shownKeyRef.current = null
      if (map.hasLayer(popup)) map.closePopup()
      return
    }
    popup.setLatLng(marker.getLatLng()).setContent(noteHost)
    if (!map.hasLayer(popup)) popup.openOn(map)
    if (shownKeyRef.current !== openKey) {
      shownKeyRef.current = openKey
      focusNote()
    }
  }, [openKey, tacks])

  // "Show on map": move closer to the tack and open its note.
  useEffect(() => {
    const map = mapRef.current
    const marker = showRequest ? markersRef.current.get(showRequest.key) : undefined
    if (!map || !showRequest || !marker) return
    const closer = Math.max(map.getZoom(), fittedZoomRef.current + SHOW_ON_MAP_STEPS)
    map.setView(marker.getLatLng(), closer, { animate: !reducedMotion })
    if (openKeyRef.current === showRequest.key) focusNote()
    else onOpenChangeRef.current(showRequest.key)
    // Runs once per request; everything else is read from refs.
  }, [showRequest])

  const openTack = openKey ? tacks.find((tack) => tackKey(tack) === openKey) : undefined

  return (
    <>
      <div
        ref={containerRef}
        className={styles.map}
        role="region"
        aria-label="Map of places we've been"
      />
      {openTack && createPortal(renderNote(openTack), noteHost)}
    </>
  )
}
