import { distanceMeters, type LatLng } from '../lib/geo'
import type { OngoingOutage, Outage } from '../outages/types'
import { MAX_NEARBY_CANDIDATES, NEARBY_RADIUS_M } from './config'

export type NearbyOutage = {
  outage: OngoingOutage
  distanceM: number
}

/**
 * Ongoing outages near a point, nearest first.
 *
 * Restored outages are skipped: a new power cut there is a new outage.
 *
 * BACKEND: this scans every outage in the browser, which only works because
 * the list is small. On the server it becomes an indexed PostGIS query
 * (e.g. ST_DWithin on a geography column, ordered by distance).
 */
export function findNearbyOutages(
  outages: Outage[],
  point: LatLng,
  radiusM = NEARBY_RADIUS_M,
  limit = MAX_NEARBY_CANDIDATES,
): NearbyOutage[] {
  return outages
    .filter((outage): outage is OngoingOutage => outage.status === 'ongoing')
    .map((outage) => ({ outage, distanceM: distanceMeters(point, outage) }))
    .filter(({ distanceM }) => distanceM <= radiusM)
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, limit)
}
