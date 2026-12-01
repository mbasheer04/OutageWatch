import { useEffect } from 'react'
import { useMap, useMapEvents } from 'react-leaflet'
import { PendingReportMarker } from './PendingReportMarker'
import type { PendingLocation } from './useReportFlow'

/** How far to zoom in when jumping to the device's location. */
const DEVICE_LOCATION_ZOOM = 15

type ReportModeLayerProps = {
  active: boolean
  location: PendingLocation | null
  onLocationChange: (location: PendingLocation) => void
}

/**
 * Map-side behaviour of report mode. Must be rendered inside <MapContainer>.
 */
export function ReportModeLayer({ active, location, onLocationChange }: ReportModeLayerProps) {
  const map = useMap()

  // MapContainer only reads `className` on mount, so toggle the class on
  // Leaflet's container directly.
  useEffect(() => {
    const container = map.getContainer()
    container.classList.toggle('map--reporting', active)
    return () => container.classList.remove('map--reporting')
  }, [map, active])

  // Tapping the map picks (or moves) the report location.
  useMapEvents({
    click(event) {
      if (active) {
        onLocationChange({ lat: event.latlng.lat, lng: event.latlng.lng, method: 'map' })
      }
    },
  })

  // Jump to a new device location. Map picks stay where they are, since the
  // user is already looking at that spot.
  useEffect(() => {
    if (location?.method === 'device') {
      map.flyTo([location.lat, location.lng], Math.max(map.getZoom(), DEVICE_LOCATION_ZOOM))
    }
  }, [map, location])

  if (!active || location == null) {
    return null
  }
  return <PendingReportMarker location={location} onMove={onLocationChange} />
}
