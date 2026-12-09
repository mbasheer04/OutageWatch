import { MARKER_RADIUS, markerPathOptions, STATUS_COLOR } from '../outages/markerStyle'
import type { Outage, OutageSource } from '../outages/types'

/** A small SVG copy of a map marker, drawn with the same style as the map. */
function Swatch({ status, source }: { status: Outage['status']; source: OutageSource }) {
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

function Dot({ status }: { status: Outage['status'] }) {
  return <span className="map-legend__dot" style={{ background: STATUS_COLOR[status] }} />
}

/** Explains marker colours (status) and shapes (source). */
export function MapLegend() {
  return (
    <aside className="map-legend" aria-label="Map Legend">
      <ul className="map-legend__list">
        <li>
          <Dot status="ongoing" /> Ongoing
        </li>
        <li>
          <Dot status="restored" /> Restored
        </li>
        <li>
          <Swatch status="ongoing" source="official" /> Official Data
        </li>
        <li>
          <Swatch status="ongoing" source="community" /> Community Report
        </li>
      </ul>
    </aside>
  )
}
