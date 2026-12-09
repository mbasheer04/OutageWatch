import { describe, expect, it } from 'vitest'
import { ONE_TENTH_KM_LAT, ongoing, restored } from '../test/fixtures'
import { findNearbyOutages } from './findNearbyOutages'

const point = { lat: 51.5, lng: -0.1 }
/** An outage `tenths` × ~111 m north of the point. */
const north = (id: string, tenths: number) =>
  ongoing({ id, lat: point.lat + tenths * ONE_TENTH_KM_LAT, lng: point.lng })

describe('findNearbyOutages', () => {
  it('returns ongoing outages within the radius, nearest first', () => {
    const result = findNearbyOutages([north('far', 8), north('near', 2)], point, 1000)
    expect(result.map((r) => r.outage.id)).toEqual(['near', 'far'])
    expect(result[0].distanceM).toBeGreaterThan(200)
    expect(result[0].distanceM).toBeLessThan(250)
  })

  it('ignores outages outside the radius', () => {
    expect(findNearbyOutages([north('out', 20)], point, 1000)).toEqual([])
  })

  it('ignores restored outages, however close', () => {
    expect(findNearbyOutages([restored({ ...point })], point, 1000)).toEqual([])
  })

  it('returns at most `limit` results', () => {
    const outages = [1, 2, 3, 4, 5].map((n) => north(`o${n}`, n))
    const result = findNearbyOutages(outages, point, 1000, 3)
    expect(result.map((r) => r.outage.id)).toEqual(['o1', 'o2', 'o3'])
  })
})
