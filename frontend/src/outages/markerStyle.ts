import type { PathOptions } from 'leaflet'
import type { Outage, OutageSource } from './types'

/** Colour shows the status. */
export const STATUS_COLOR: Record<Outage['status'], string> = {
  ongoing: '#dc2626',
  restored: '#16a34a',
}

export const STATUS_LABEL: Record<Outage['status'], string> = {
  ongoing: 'Ongoing',
  restored: 'Restored',
}

export const SOURCE_LABEL: Record<OutageSource, string> = {
  official: 'Official',
  community: 'Community',
}

export const MARKER_RADIUS = 8

/**
 * Shape shows the source (FR-005 / FR-017): official outages are solid dots,
 * community reports are hollow with a dashed ring, so they never look like
 * confirmed utility data.
 */
export function markerPathOptions(
  status: Outage['status'],
  source: OutageSource,
): PathOptions {
  const color = STATUS_COLOR[status]
  return source === 'official'
    ? { color: '#fff', weight: 2, fillColor: color, fillOpacity: 0.95 }
    : { color, weight: 2.5, dashArray: '4 3', fillColor: color, fillOpacity: 0.2 }
}
