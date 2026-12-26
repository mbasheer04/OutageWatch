import type { Outage } from './types'

/**
 * What the map says about an outage. Nobody tells us when the power comes back after a
 * community report, so one that people stop reporting becomes "possibly ongoing".
 */
export type DisplayStatus = Outage['status'] | 'possiblyOngoing'

/**
 * How long after its last report a community outage still counts as ongoing. The API
 * stops sending it after 7 days (SHOW_UNRESTORED_REPORTS_FOR in backend/app/config.py).
 */
export const POSSIBLY_ONGOING_AFTER_MS = 24 * 60 * 60 * 1000

export function displayStatusOf(outage: Outage, now = Date.now()): DisplayStatus {
  // The server moves lastUpdatedAt on with every new report or confirmation.
  const isStale = now - Date.parse(outage.lastUpdatedAt) >= POSSIBLY_ONGOING_AFTER_MS
  return outage.source === 'community' && outage.status === 'ongoing' && isStale
    ? 'possiblyOngoing'
    : outage.status
}
