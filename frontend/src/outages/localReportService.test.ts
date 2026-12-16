import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { localReportService as service } from './localReportService'
import { mockOutages } from './mock'

/** Runs a service call past its simulated network delay. */
async function settle<T>(promise: Promise<T>): Promise<T> {
  await vi.runAllTimersAsync()
  return promise
}

const ongoingMock = mockOutages.find((o) => o.status === 'ongoing')!
const restoredMock = mockOutages.find((o) => o.status === 'restored')!
const here = { lat: 51.5, lng: -0.1, locationMethod: 'map' } as const

describe('localReportService', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('lists the mock outages when nothing has been reported', async () => {
    expect(await settle(service.listOutages())).toEqual(mockOutages)
  })

  it('creates an ongoing community outage from a report', async () => {
    const created = await settle(
      service.submitReport({ lat: 51.6, lng: -0.2, locationMethod: 'map' }),
    )
    expect(created).toMatchObject({
      lat: 51.6,
      lng: -0.2,
      status: 'ongoing',
      source: 'community',
      reportCount: 1,
    })
  })

  it('keeps reports across calls (i.e. page reloads)', async () => {
    const created = await settle(
      service.submitReport({ lat: 51.6, lng: -0.2, locationMethod: 'map' }),
    )
    const listed = await settle(service.listOutages())
    expect(listed).toHaveLength(mockOutages.length + 1)
    expect(listed).toContainEqual(created)
  })

  it('adds one to the report count on each confirmation', async () => {
    const first = await settle(service.confirmOutage(ongoingMock.id, here))
    const second = await settle(service.confirmOutage(ongoingMock.id, here))
    expect(first.reportCount).toBe(ongoingMock.reportCount + 1)
    expect(second.reportCount).toBe(ongoingMock.reportCount + 2)

    const listed = await settle(service.listOutages())
    expect(listed.find((o) => o.id === ongoingMock.id)?.reportCount).toBe(
      ongoingMock.reportCount + 2,
    )
  })

  it('refuses to confirm restored or unknown outages', async () => {
    const restoredCall = service.confirmOutage(restoredMock.id, here)
    const unknownCall = service.confirmOutage('nope', here)
    // Attach handlers before running timers so the rejections aren't "unhandled".
    const checks = Promise.all([
      expect(restoredCall).rejects.toThrow(/restored/),
      expect(unknownCall).rejects.toThrow(/not found/),
    ])
    await vi.runAllTimersAsync()
    await checks
  })

  it('recovers from corrupt storage', async () => {
    localStorage.setItem('outagewatch.dev.reports', '{not json')
    expect(await settle(service.listOutages())).toEqual(mockOutages)
  })
})
