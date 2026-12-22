import { svg } from 'leaflet'
import { useState, type ReactNode } from 'react'
import { MapContainer, TileLayer } from 'react-leaflet'
import { OutageMarker } from '../outages/OutageMarker'
import type { Outage } from '../outages/types'
import { DEFAULT_CENTER, DEFAULT_ZOOM, MIN_ZOOM } from './camera'

/**
 * How far past the screen to draw markers (1 = a full screen on every side).
 *
 * Leaflet only redraws this area when the map stops moving, and its default is
 * 0.1. Markers further out would stay invisible until the end of a drag, even
 * with their data already loaded.
 */
const MARKER_DRAW_MARGIN = 1

type OutageMapProps = {
  outages: Outage[]
  /** Extra layers rendered inside the map (e.g. report mode). */
  children?: ReactNode
}

export function OutageMap({ outages, children }: OutageMapProps) {
  const [renderer] = useState(() => svg({ padding: MARKER_DRAW_MARGIN }))

  return (
    <MapContainer
      center={DEFAULT_CENTER}
      zoom={DEFAULT_ZOOM}
      minZoom={MIN_ZOOM}
      className="map"
      attributionControl={false}
      renderer={renderer}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {outages.map((outage) => (
        <OutageMarker key={outage.id} outage={outage} />
      ))}
      {children}
    </MapContainer>
  )
}
