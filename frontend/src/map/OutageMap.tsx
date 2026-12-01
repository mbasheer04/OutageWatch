import type { ReactNode } from 'react'
import { MapContainer, TileLayer } from 'react-leaflet'
import { OutageMarker } from '../outages/OutageMarker'
import type { Outage } from '../outages/types'
import { DEFAULT_CENTER, DEFAULT_ZOOM, MIN_ZOOM } from './camera'

type OutageMapProps = {
  outages: Outage[]
  /** Extra layers rendered inside the map (e.g. report mode). */
  children?: ReactNode
}

export function OutageMap({ outages, children }: OutageMapProps) {
  return (
    <MapContainer
      center={DEFAULT_CENTER}
      zoom={DEFAULT_ZOOM}
      minZoom={MIN_ZOOM}
      className="map"
      attributionControl={false}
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
