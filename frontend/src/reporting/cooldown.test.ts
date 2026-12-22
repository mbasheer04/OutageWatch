import { describe, expect, it } from 'vitest'
import { ONE_TENTH_KM_LAT } from '../test/fixtures'
import { distanceMeters } from '../lib/geo'
import { REPORT_COOLDOWN_MS, SAME_SPOT_RADIUS_M } from './config'
import { cooldownUntil, recordSubmission } from './cooldown'

const here = { lat: 51.5, lng: -0.1 }
const T0 = Date.parse('2026-12-01T12:00:00.000Z')

describe('cooldown', () => {
  it('allows the first submission', () => {
    expect(cooldownUntil(here, T0)).toBeNull()
  })

  it('blocks the same spot until the cooldown ends', () => {
    recordSubmission(here, T0)
    expect(cooldownUntil(here, T0 + 1000)?.getTime()).toBe(T0 + REPORT_COOLDOWN_MS)
    expect(cooldownUntil(here, T0 + REPORT_COOLDOWN_MS)).toBeNull()
  })

  it('blocks a few doors away but not further down the street', () => {
    recordSubmission(here, T0)
    // ONE_TENTH_KM_LAT is ~100 m, so these are ~10 m and ~50 m away.
    const fewDoorsAway = { lat: here.lat + ONE_TENTH_KM_LAT * 0.1, lng: here.lng }
    const downTheStreet = { lat: here.lat + ONE_TENTH_KM_LAT * 0.5, lng: here.lng }
    expect(distanceMeters(here, fewDoorsAway)).toBeLessThan(SAME_SPOT_RADIUS_M)
    expect(distanceMeters(here, downTheStreet)).toBeGreaterThan(SAME_SPOT_RADIUS_M)
    expect(cooldownUntil(fewDoorsAway, T0 + 1000)).not.toBeNull()
    expect(cooldownUntil(downTheStreet, T0 + 1000)).toBeNull()
  })

  it('counts from the most recent nearby submission', () => {
    recordSubmission(here, T0)
    recordSubmission(here, T0 + 60_000)
    expect(cooldownUntil(here, T0 + 120_000)?.getTime()).toBe(
      T0 + 60_000 + REPORT_COOLDOWN_MS,
    )
  })

  it('drops expired entries when recording', () => {
    recordSubmission(here, T0)
    recordSubmission({ lat: 0, lng: 0 }, T0 + REPORT_COOLDOWN_MS + 1)
    const stored = JSON.parse(localStorage.getItem('outagewatch.dev.recentSubmissions')!)
    expect(stored).toHaveLength(1)
  })

  it('treats corrupt storage as empty', () => {
    localStorage.setItem('outagewatch.dev.recentSubmissions', '{not json')
    expect(cooldownUntil(here, T0)).toBeNull()
  })
})
