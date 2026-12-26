import type { DisplayStatus } from '../outages/displayStatus'
import {
  MARKER_RADIUS,
  markerPathOptions,
  STATUS_COLOR,
  STATUS_LABEL,
} from '../outages/markerStyle'
import type { OutageSource } from '../outages/types'

/** A small SVG copy of a map marker, drawn with the same style as the map. */
function Swatch({ status, source }: { status: DisplayStatus; source: OutageSource }) {
  const style = markerPathOptions(status, source)
  const size = MARKER_RADIUS * 2 + 6
  return (
    <svg width={size} height={size} aria-hidden>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={MARKER_RADIUS}
        stroke={style.color}
        strokeWidth={style.weight}
        strokeDasharray={style.dashArray as string | undefined}
        fill={style.fillColor}
        fillOpacity={style.fillOpacity}
      />
    </svg>
  )
}

function StatusItem({ status }: { status: DisplayStatus }) {
  return (
    <li>
      <span className="map-legend__dot" style={{ background: STATUS_COLOR[status] }} />{' '}
      {STATUS_LABEL[status]}
    </li>
  )
}

/** Explains marker colours (status) and shapes (source), and credits the data. */
export function MapLegend() {
  return (
    <aside className="map-legend" aria-label="Map Legend">
      <ul className="map-legend__list">
        <StatusItem status="ongoing" />
        <StatusItem status="possiblyOngoing" />
        <StatusItem status="restored" />
        <li>
          <Swatch status="ongoing" source="official" /> Official Data
        </li>
        <li>
          <Swatch status="ongoing" source="community" /> Community Report
        </li>
      </ul>
      {/* Both licences require these. */}
      <p className="map-legend__credit">
        Official data:{' '}
        <a href="https://ukpowernetworks.opendatasoft.com/explore/dataset/ukpn-live-faults/">
          UK Power Networks
        </a>{' '}
        (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>)
        <br />
        Map: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors
      </p>
    </aside>
  )
}
