import { useEffect } from 'react'
import { useMap } from 'react-leaflet'

type ReportModeLayerProps = {
  active: boolean
}

/**
 * Map-side behaviour of report mode. Must be rendered inside <MapContainer>.
 *
 * For now it only switches the cursor. Step 5 adds map-click handling here
 * (useMapEvents) to pick the report location.
 */
export function ReportModeLayer({ active }: ReportModeLayerProps) {
  const map = useMap()

  // MapContainer only reads `className` on mount, so toggle the class on
  // Leaflet's container directly.
  useEffect(() => {
    const container = map.getContainer()
    container.classList.toggle('map--reporting', active)
    return () => container.classList.remove('map--reporting')
  }, [map, active])

  return null
}
