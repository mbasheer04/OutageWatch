import { CircleMarker, Popup } from 'react-leaflet'
import { formatDateTime, formatOptionalDateTime } from '../lib/time'
import type { Outage } from './types'

const STATUS_COLOR: Record<Outage['status'], string> = {
  ongoing: '#c0392b',
  restored: '#27ae60',
}

const STATUS_LABEL: Record<Outage['status'], string> = {
  ongoing: 'Ongoing',
  restored: 'Restored',
}

type OutageMarkerProps = {
  outage: Outage
}

export function OutageMarker({ outage }: OutageMarkerProps) {
  return (
    <CircleMarker
      center={[outage.lat, outage.lng]}
      radius={8}
      pathOptions={{
        color: STATUS_COLOR[outage.status],
        fillColor: STATUS_COLOR[outage.status],
        fillOpacity: 0.85,
      }}
    >
      <Popup>
        <strong>{outage.areaLabel}</strong>
        <div>Status: {STATUS_LABEL[outage.status]}</div>
        <div>Started: {formatDateTime(outage.startedAt)}</div>
        {outage.status === 'ongoing' ? (
          <div>
            Estimated Restore: {formatOptionalDateTime(outage.estimatedRestoreAt)}
          </div>
        ) : (
          <div>Restored: {formatDateTime(outage.restoredAt)}</div>
        )}
      </Popup>
    </CircleMarker>
  )
}
