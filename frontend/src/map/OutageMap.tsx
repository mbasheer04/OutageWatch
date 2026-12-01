import { MapContainer, TileLayer } from 'react-leaflet'
import { OutageMarker } from '../outages/OutageMarker'
import type { Outage } from '../outages/types'
import { ReportModeLayer } from '../reporting/ReportModeLayer'
import { DEFAULT_CENTER, DEFAULT_ZOOM, MIN_ZOOM } from './camera'

type OutageMapProps = {
  outages: Outage[]
  /** True while the user is picking a location for a report. */
  isReporting?: boolean
}

export function OutageMap({ outages, isReporting = false }: OutageMapProps) {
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
      <ReportModeLayer active={isReporting} />
    </MapContainer>
  )
}
