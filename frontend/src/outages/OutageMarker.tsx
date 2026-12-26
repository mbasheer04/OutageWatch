import { CircleMarker, Popup } from 'react-leaflet'
import { formatDateTime, formatOptionalDateTime } from '../lib/time'
import { displayStatusOf } from './displayStatus'
import { MARKER_RADIUS, markerPathOptions, STATUS_LABEL } from './markerStyle'
import type { Outage } from './types'

type OutageMarkerProps = {
  outage: Outage
}

function people(count: number): string {
  return `${count} ${count === 1 ? 'Person' : 'People'} Affected`
}

export function OutageMarker({ outage }: OutageMarkerProps) {
  const isCommunity = outage.source === 'community'
  const status = displayStatusOf(outage)

  return (
    <CircleMarker
      center={[outage.lat, outage.lng]}
      radius={MARKER_RADIUS}
      pathOptions={markerPathOptions(status, outage.source)}
    >
      <Popup>
        <div className="outage-popup">
          <strong className="outage-popup__title">{outage.areaLabel}</strong>
          <div
            className={`outage-popup__source outage-popup__source--${outage.source}`}
          >
            {isCommunity
              ? `Community Report · ${people(outage.reportCount)}`
              : 'Official Utility Data'}
          </div>
          <dl className="outage-popup__details">
            <dt>Status</dt>
            <dd>{STATUS_LABEL[status]}</dd>
            <dt>Started</dt>
            <dd>{formatDateTime(outage.startedAt)}</dd>
            {outage.status === 'ongoing' ? (
              <>
                <dt>Estimated Restore</dt>
                <dd>{formatOptionalDateTime(outage.estimatedRestoreAt)}</dd>
              </>
            ) : (
              <>
                <dt>Restored</dt>
                <dd>{formatDateTime(outage.restoredAt)}</dd>
              </>
            )}
            {!isCommunity && outage.reportCount > 0 && (
              <>
                <dt>Community</dt>
                <dd>{people(outage.reportCount)}</dd>
              </>
            )}
            <dt>Last Updated</dt>
            <dd>{formatDateTime(outage.lastUpdatedAt)}</dd>
          </dl>
          {status === 'possiblyOngoing' && (
            <p className="outage-popup__warning">
              No one has reported this in the last 24 hours. The power may be back on.
            </p>
          )}
          {isCommunity && (
            <p className="outage-popup__note">
              Reported by people nearby. Not confirmed by the utility.
            </p>
          )}
        </div>
      </Popup>
    </CircleMarker>
  )
}
