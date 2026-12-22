import { describe, expect, it } from 'vitest'
import { boundsAround, clampBounds, distanceMeters, formatDistance } from './geo'

describe('distanceMeters', () => {
  it('is zero for the same point', () => {
    expect(distanceMeters({ lat: 51.5, lng: -0.1 }, { lat: 51.5, lng: -0.1 })).toBe(0)
  })

  it('matches the known London to Paris distance (~344 km)', () => {
    const london = { lat: 51.5074, lng: -0.1278 }
    const paris = { lat: 48.8566, lng: 2.3522 }
    expect(distanceMeters(london, paris) / 1000).toBeCloseTo(343.5, 0)
  })

  it('is symmetric', () => {
    const a = { lat: 51.5, lng: -0.1 }
    const b = { lat: 51.52, lng: -0.05 }
    expect(distanceMeters(a, b)).toBeCloseTo(distanceMeters(b, a), 6)
  })
})

describe('boundsAround', () => {
  it('reaches the radius in every direction', () => {
    const point = { lat: 51.5, lng: -0.1 }
    const box = boundsAround(point, 1000)
    expect(distanceMeters(point, { ...point, lat: box.maxLat })).toBeCloseTo(1000, 0)
    expect(distanceMeters(point, { ...point, lat: box.minLat })).toBeCloseTo(1000, 0)
    expect(distanceMeters(point, { ...point, lng: box.maxLng })).toBeGreaterThanOrEqual(1000)
    expect(distanceMeters(point, { ...point, lng: box.minLng })).toBeGreaterThanOrEqual(1000)
  })
})

describe('clampBounds', () => {
  it('limits a zoomed-out view to one world', () => {
    expect(clampBounds({ minLng: -400, minLat: -95, maxLng: 400, maxLat: 95 })).toEqual({
      minLng: -180,
      minLat: -90,
      maxLng: 180,
      maxLat: 90,
    })
  })
})

describe('formatDistance', () => {
  it('shows metres under a kilometre, rounded to 10 m', () => {
    expect(formatDistance(347)).toBe('350 m')
    expect(formatDistance(4)).toBe('0 m')
  })

  it('shows kilometres from 1 km, to one decimal', () => {
    expect(formatDistance(1000)).toBe('1.0 km')
    expect(formatDistance(1260)).toBe('1.3 km')
  })
})
