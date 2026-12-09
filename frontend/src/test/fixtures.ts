import type { OngoingOutage, RestoredOutage } from '../outages/types'

/** Builds an ongoing outage for tests; override any field. */
export function ongoing(overrides: Partial<OngoingOutage> = {}): OngoingOutage {
  return {
    id: 'ongoing-1',
    lat: 51.5,
    lng: -0.1,
    status: 'ongoing',
    source: 'official',
    areaLabel: 'Test Area',
    startedAt: '2026-12-01T10:00:00.000Z',
    lastUpdatedAt: '2026-12-01T10:00:00.000Z',
    estimatedRestoreAt: null,
    reportCount: 0,
    ...overrides,
  }
}

/** Builds a restored outage for tests; override any field. */
export function restored(overrides: Partial<RestoredOutage> = {}): RestoredOutage {
  return {
    id: 'restored-1',
    lat: 51.5,
    lng: -0.1,
    status: 'restored',
    source: 'official',
    areaLabel: 'Test Area',
    startedAt: '2026-12-01T10:00:00.000Z',
    lastUpdatedAt: '2026-12-01T12:00:00.000Z',
    restoredAt: '2026-12-01T12:00:00.000Z',
    reportCount: 0,
    ...overrides,
  }
}

/** About 111 m of latitude, for placing points a known distance apart. */
export const ONE_TENTH_KM_LAT = 0.0009
