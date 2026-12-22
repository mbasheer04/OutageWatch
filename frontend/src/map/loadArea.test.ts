import { describe, expect, it } from 'vitest'
import { containsBounds, type BoundingBox } from '../lib/geo'
import { areaToLoad, MAX_AGE_MS } from './loadArea'

const NOW = 1_000_000

/** A one-degree-wide screen, moved east by `lng` degrees. */
function screen(lng = 0): BoundingBox {
  return { minLng: lng, minLat: 50, maxLng: lng + 1, maxLat: 51 }
}

function load(visible: BoundingBox) {
  const area = areaToLoad(visible, null, NOW)
  if (area == null) {
    throw new Error('Expected an area to load')
  }
  return { area, at: NOW }
}

describe('areaToLoad', () => {
  it('loads more than the screen the first time', () => {
    expect(load(screen()).area).toEqual({
      minLng: -0.75,
      minLat: 49.25,
      maxLng: 1.75,
      maxLat: 51.75,
    })
  })

  it('loads nothing for a short pan', () => {
    expect(areaToLoad(screen(0.4), load(screen()), NOW)).toBeNull()
  })

  it('loads again before the screen reaches the edge', () => {
    const loaded = load(screen())
    const moved = screen(0.6)
    expect(containsBounds(loaded.area, moved)).toBe(true)
    expect(areaToLoad(moved, loaded, NOW)).not.toBeNull()
  })

  it('loads nothing when zooming in, but loads when zooming out', () => {
    const loaded = load(screen())
    const zoomedIn = { minLng: 0.25, minLat: 50.25, maxLng: 0.75, maxLat: 50.75 }
    const zoomedOut = { minLng: -0.5, minLat: 49.5, maxLng: 1.5, maxLat: 51.5 }
    expect(areaToLoad(zoomedIn, loaded, NOW)).toBeNull()
    expect(areaToLoad(zoomedOut, loaded, NOW)).not.toBeNull()
  })

  it('reloads the same area once it is out of date', () => {
    const loaded = load(screen())
    expect(areaToLoad(screen(), loaded, NOW + MAX_AGE_MS - 1)).toBeNull()
    expect(areaToLoad(screen(), loaded, NOW + MAX_AGE_MS)).not.toBeNull()
  })

  it('does not keep reloading when the whole world is visible', () => {
    const world = { minLng: -300, minLat: -85, maxLng: 300, maxLat: 85 }
    const moved = { ...world, minLng: -290, maxLng: 310 }
    expect(areaToLoad(moved, load(world), NOW)).toBeNull()
  })
})
