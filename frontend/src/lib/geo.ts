export type LatLng = { lat: number; lng: number }

/** A rectangular map area in degrees. */
export type BoundingBox = {
  minLng: number
  minLat: number
  maxLng: number
  maxLat: number
}

const EARTH_RADIUS_M = 6_371_000

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180
}

/** Great-circle distance between two points in metres (haversine formula). */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const dLat = toRadians(b.lat - a.lat)
  const dLng = toRadians(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h))
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

/** Limits a box to real coordinates. A zoomed-out map can show more than one world. */
export function clampBounds(box: BoundingBox): BoundingBox {
  return {
    minLng: clamp(box.minLng, -180, 180),
    minLat: clamp(box.minLat, -90, 90),
    maxLng: clamp(box.maxLng, -180, 180),
    maxLat: clamp(box.maxLat, -90, 90),
  }
}

/** Grows a box on every side by a fraction of its size (0.5 = half its width and height). */
export function padBounds(box: BoundingBox, fraction: number): BoundingBox {
  const lng = (box.maxLng - box.minLng) * fraction
  const lat = (box.maxLat - box.minLat) * fraction
  return {
    minLng: box.minLng - lng,
    minLat: box.minLat - lat,
    maxLng: box.maxLng + lng,
    maxLat: box.maxLat + lat,
  }
}

/** Whether `inner` lies entirely inside `outer`. */
export function containsBounds(outer: BoundingBox, inner: BoundingBox): boolean {
  return (
    outer.minLng <= inner.minLng &&
    outer.minLat <= inner.minLat &&
    outer.maxLng >= inner.maxLng &&
    outer.maxLat >= inner.maxLat
  )
}

/** The smallest box containing every point within `radiusM` of `point`. */
export function boundsAround(point: LatLng, radiusM: number): BoundingBox {
  const dLat = (radiusM / EARTH_RADIUS_M) * (180 / Math.PI)
  // A degree of longitude gets shorter towards the poles. Measure at the
  // box's edge nearest a pole, where the box has to be widest.
  const widestLat = Math.min(Math.abs(point.lat) + dLat, 89.9)
  const dLng = dLat / Math.cos(toRadians(widestLat))
  return clampBounds({
    minLng: point.lng - dLng,
    minLat: point.lat - dLat,
    maxLng: point.lng + dLng,
    maxLat: point.lat + dLat,
  })
}

/** "350 m" under a kilometre (rounded to 10 m), otherwise "1.2 km". */
export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters / 10) * 10} m`
  }
  return `${(meters / 1000).toFixed(1)} km`
}
