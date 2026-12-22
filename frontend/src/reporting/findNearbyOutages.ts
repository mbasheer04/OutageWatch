import { distanceMeters, type LatLng } from '../lib/geo'
import type { OngoingOutage, Outage } from '../outages/types'
import { MAX_NEARBY_CANDIDATES, SAME_SPOT_RADIUS_M } from './config'

export type NearbyOutage = {
  outage: OngoingOutage
  distanceM: number
}

/**
 * Ongoing outages near a point, nearest first.
 *
 * Restored outages are skipped: a new power cut there is a new outage.
 *
 * Expects outages already narrowed to a box around the point (the server does
 * that with an indexed query); this trims the corners, sorts and limits.
 */
export function findNearbyOutages(
  outages: Outage[],
  point: LatLng,
  radiusM = SAME_SPOT_RADIUS_M,
  limit = MAX_NEARBY_CANDIDATES,
): NearbyOutage[] {
  return outages
    .filter((outage): outage is OngoingOutage => outage.status === 'ongoing')
    .map((outage) => ({ outage, distanceM: distanceMeters(point, outage) }))
    .filter(({ distanceM }) => distanceM <= radiusM)
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, limit)
}
