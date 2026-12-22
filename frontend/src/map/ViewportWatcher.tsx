import { useEffect, useRef } from 'react'
import { useMap, useMapEvents } from 'react-leaflet'
import type { BoundingBox } from '../lib/geo'
import { areaToLoad, type LoadedArea } from './loadArea'

type ViewportWatcherProps = {
  /** Called with an area to load, on start and when the map nears the edge of the last one. */
  onChange: (area: BoundingBox) => void
}

/** Decides which area to load as the map moves. Must be rendered inside <MapContainer>. */
export function ViewportWatcher({ onChange }: ViewportWatcherProps) {
  const map = useMap()
  const loaded = useRef<LoadedArea | null>(null)

  function check() {
    const bounds = map.getBounds()
    const now = Date.now()
    const area = areaToLoad(
      {
        minLng: bounds.getWest(),
        minLat: bounds.getSouth(),
        maxLng: bounds.getEast(),
        maxLat: bounds.getNorth(),
      },
      loaded.current,
      now,
    )
    if (area != null) {
      loaded.current = { area, at: now }
      onChange(area)
    }
  }

  // `move` fires continuously while dragging, gliding and zooming, so loading
  // starts before the map stops. Most checks find nothing to do.
  useMapEvents({ move: check, moveend: check })

  // Leaflet doesn't fire these for the starting position.
  useEffect(() => {
    check()
    // Only on mount; later changes come from map events.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return null
}
