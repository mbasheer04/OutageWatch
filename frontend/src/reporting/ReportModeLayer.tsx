import { latLngBounds } from 'leaflet'
import { useEffect } from 'react'
import { useMap, useMapEvents } from 'react-leaflet'
import type { NearbyOutage } from './findNearbyOutages'
import { PendingReportMarker } from './PendingReportMarker'
import type { PendingLocation } from './useReportFlow'

/** How far to zoom in when jumping to the device's location. */
const DEVICE_LOCATION_ZOOM = 15

type ReportModeLayerProps = {
  location: PendingLocation | null
  /** True while the user may still place or move the pin. */
  editable: boolean
  /** Nearby outages being offered; the map frames them with the pin. */
  candidates: NearbyOutage[]
  onLocationChange: (location: PendingLocation) => void
}

/**
 * Map-side behaviour of report mode. Must be rendered inside <MapContainer>.
 */
export function ReportModeLayer({
  location,
  editable,
  candidates,
  onLocationChange,
}: ReportModeLayerProps) {
  const map = useMap()

  // Crosshair cursor while picking. MapContainer only reads `className` on
  // mount, so toggle the class on Leaflet's container directly.
  useEffect(() => {
    const container = map.getContainer()
    container.classList.toggle('map--reporting', editable)
    return () => container.classList.remove('map--reporting')
  }, [map, editable])

  // Tapping the map picks (or moves) the report location.
  useMapEvents({
    click(event) {
      if (editable) {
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

  // Show the pin and the nearby outages together, so the user can see which
  // ones they're being asked about.
  useEffect(() => {
    if (location == null || candidates.length === 0) {
      return
    }
    const bounds = latLngBounds([
      [location.lat, location.lng],
      ...candidates.map(({ outage }): [number, number] => [outage.lat, outage.lng]),
    ])
    map.flyToBounds(bounds, { padding: [80, 80], maxZoom: 16 })
  }, [map, location, candidates])

  if (location == null) {
    return null
  }
  return (
    <PendingReportMarker location={location} draggable={editable} onMove={onLocationChange} />
  )
}
