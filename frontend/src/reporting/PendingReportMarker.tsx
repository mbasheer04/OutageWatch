import { divIcon, type LeafletEventHandlerFnMap, type Marker as LeafletMarker } from 'leaflet'
import { useMemo } from 'react'
import { Circle, Marker } from 'react-leaflet'
import type { PendingLocation } from './useReportFlow'

// A CSS-drawn pin. Leaflet's default marker image doesn't resolve with
// bundlers like Vite without extra setup, and this is easier to style anyway.
const PIN_ICON = divIcon({
  className: 'pending-pin',
  html: '<span class="pending-pin__shape"></span>',
  iconSize: [24, 24],
  // The pin's tip: the bottom corner of a 24px square rotated 45°.
  iconAnchor: [12, 29],
})

type PendingReportMarkerProps = {
  location: PendingLocation
  draggable: boolean
  onMove: (location: PendingLocation) => void
}

export function PendingReportMarker({ location, draggable, onMove }: PendingReportMarkerProps) {
  const eventHandlers = useMemo<LeafletEventHandlerFnMap>(
    () => ({
      dragend(event) {
        const { lat, lng } = (event.target as LeafletMarker).getLatLng()
        // Once dragged, the user has chosen the spot by hand, so it's a map
        // pick and the device's accuracy radius no longer applies.
        onMove({ lat, lng, method: 'map' })
      },
    }),
    [onMove],
  )

  return (
    <>
      {location.accuracyM != null && (
        <Circle
          center={[location.lat, location.lng]}
          radius={location.accuracyM}
          interactive={false}
          pathOptions={{ color: '#2c7be5', weight: 1, fillOpacity: 0.1 }}
        />
      )}
      <Marker
        position={[location.lat, location.lng]}
        icon={PIN_ICON}
        draggable={draggable}
        autoPan
        title="Report Location"
        eventHandlers={eventHandlers}
      />
    </>
  )
}
