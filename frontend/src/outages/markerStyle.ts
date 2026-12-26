import type { PathOptions } from 'leaflet'
import type { DisplayStatus } from './displayStatus'
import type { OutageSource } from './types'

/** Colour shows the status. */
export const STATUS_COLOR: Record<DisplayStatus, string> = {
  ongoing: '#dc2626',
  possiblyOngoing: '#f97316',
  restored: '#16a34a',
}

export const STATUS_LABEL: Record<DisplayStatus, string> = {
  ongoing: 'Ongoing',
  possiblyOngoing: 'Possibly Ongoing',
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
  status: DisplayStatus,
  source: OutageSource,
): PathOptions {
  const color = STATUS_COLOR[status]
  return source === 'official'
    ? { color: '#fff', weight: 2, fillColor: color, fillOpacity: 0.95 }
    : { color, weight: 2.5, dashArray: '4 3', fillColor: color, fillOpacity: 0.2 }
}
