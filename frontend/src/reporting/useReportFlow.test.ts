import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reportService } from '../outages/reportService'
import type { Outage } from '../outages/types'
import { ONE_TENTH_KM_LAT, ongoing } from '../test/fixtures'
import { recordSubmission } from './cooldown'
import { useReportFlow, type PendingLocation } from './useReportFlow'

vi.mock('../outages/reportService', () => ({
  reportService: {
    listOutages: vi.fn(),
    submitReport: vi.fn(),
    confirmOutage: vi.fn(),
  },
}))

const service = vi.mocked(reportService)

const pin: PendingLocation = { lat: 51.5, lng: -0.1, method: 'map' }
/** About 11 m from the pin. */
const nearbyOutage = ongoing({ id: 'nearby', lat: pin.lat + 0.1 * ONE_TENTH_KM_LAT, lng: pin.lng })
const farOutage = ongoing({ id: 'far', lat: pin.lat + 1, lng: pin.lng })

/** Renders the hook with a server that has `outages` near the pin. */
function setup(outages: Outage[]) {
  service.listOutages.mockResolvedValue(outages)
  const onOutageSaved = vi.fn()
  const hook = renderHook(() => useReportFlow({ onOutageSaved }))
  return { ...hook, onOutageSaved }
}

/** Starts reporting, drops the pin and presses Continue. */
async function continueWithPin(result: ReturnType<typeof setup>['result']) {
  act(() => result.current.start('map'))
  act(() => result.current.setLocation(pin))
  await act(() => result.current.continueFromLocation())
}

describe('useReportFlow', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('starts idle and opens the location step in the chosen mode', () => {
    const { result } = setup([])
    expect(result.current.state).toEqual({ step: 'idle' })
    act(() => result.current.start('device'))
    expect(result.current.state).toEqual({
      step: 'choosingLocation',
      mode: 'device',
      location: null,
      checking: false,
      error: null,
    })
  })

  it('does nothing on Continue without a location', async () => {
    const { result } = setup([])
    act(() => result.current.start('map'))
    await act(() => result.current.continueFromLocation())
    expect(result.current.state.step).toBe('choosingLocation')
  })

  it('offers nearby outages after Continue', async () => {
    const { result } = setup([nearbyOutage, farOutage])
    await continueWithPin(result)
    const { state } = result.current
    expect(state.step).toBe('nearbyOutages')
    if (state.step === 'nearbyOutages') {
      expect(state.candidates.map((c) => c.outage.id)).toEqual(['nearby'])
    }
  })

  it('asks the server for the area around the pin', async () => {
    const { result } = setup([])
    await continueWithPin(result)
    const [area] = service.listOutages.mock.calls[0]
    expect(area.minLat).toBeLessThan(pin.lat)
    expect(area.maxLat).toBeGreaterThan(pin.lat)
    expect(area.minLng).toBeLessThan(pin.lng)
    expect(area.maxLng).toBeGreaterThan(pin.lng)
  })

  it('stays on the location step with an error if the nearby check fails', async () => {
    const { result } = setup([])
    service.listOutages.mockRejectedValue(new Error('Server down'))
    await continueWithPin(result)
    expect(result.current.state).toMatchObject({
      step: 'choosingLocation',
      location: pin,
      checking: false,
      error: 'Server down',
    })
  })

  it('ignores the nearby check if the pin moves while it runs', async () => {
    const { result } = setup([])
    let respond: (outages: Outage[]) => void = () => {}
    service.listOutages.mockReturnValue(new Promise((resolve) => (respond = resolve)))
    act(() => result.current.start('map'))
    act(() => result.current.setLocation(pin))
    let check: Promise<void> = Promise.resolve()
    act(() => {
      check = result.current.continueFromLocation()
    })
    expect(result.current.state).toMatchObject({ checking: true })

    const movedPin = { ...pin, lat: pin.lat + 1 }
    act(() => result.current.setLocation(movedPin))
    await act(async () => {
      respond([nearbyOutage])
      await check
    })
    expect(result.current.state).toMatchObject({
      step: 'choosingLocation',
      location: movedPin,
      checking: false,
    })
  })

  it('goes straight to the form when nothing is nearby', async () => {
    const { result } = setup([farOutage])
    await continueWithPin(result)
    expect(result.current.state.step).toBe('details')
  })

  it('shows the cooldown screen after a recent nearby submission', async () => {
    recordSubmission(pin)
    const { result } = setup([nearbyOutage])
    await continueWithPin(result)
    expect(result.current.state.step).toBe('cooldown')
  })

  it('Back keeps the pin and switches to map mode', async () => {
    const { result } = setup([farOutage])
    act(() => result.current.start('device'))
    act(() => result.current.setLocation(pin))
    await act(() => result.current.continueFromLocation())
    act(() => result.current.backToLocation())
    expect(result.current.state).toMatchObject({
      step: 'choosingLocation',
      mode: 'map',
      location: pin,
    })
  })

  it('confirming an outage updates the map, finishes and starts the cooldown', async () => {
    const updated = { ...nearbyOutage, reportCount: 1 }
    service.confirmOutage.mockResolvedValue(updated)
    const { result, onOutageSaved } = setup([nearbyOutage])
    await continueWithPin(result)

    await act(() => result.current.confirmExisting('nearby'))

    expect(service.confirmOutage).toHaveBeenCalledWith('nearby', {
      id: expect.any(String),
      lat: pin.lat,
      lng: pin.lng,
      locationMethod: 'map',
    })
    expect(onOutageSaved).toHaveBeenCalledWith(updated)
    expect(result.current.state).toEqual({ step: 'done', outage: updated, result: 'confirmed' })

    // A second attempt at the same spot now hits the cooldown.
    act(() => result.current.start('map'))
    act(() => result.current.setLocation(pin))
    await act(() => result.current.continueFromLocation())
    expect(result.current.state.step).toBe('cooldown')
  })

  it('shows an error and stays put if confirming fails', async () => {
    service.confirmOutage.mockRejectedValue(new Error('Server down'))
    const { result, onOutageSaved } = setup([nearbyOutage])
    await continueWithPin(result)

    await act(() => result.current.confirmExisting('nearby'))

    expect(onOutageSaved).not.toHaveBeenCalled()
    expect(result.current.state).toMatchObject({
      step: 'nearbyOutages',
      confirmingId: null,
      error: 'Server down',
    })
  })

  it('submits a new report with a trimmed note', async () => {
    const created = ongoing({ id: 'new', source: 'community', reportCount: 1 })
    service.submitReport.mockResolvedValue(created)
    const { result, onOutageSaved } = setup([])
    await continueWithPin(result)

    await act(() => result.current.submitReport('  Street lights out  '))

    expect(service.submitReport).toHaveBeenCalledWith({
      id: expect.any(String),
      lat: pin.lat,
      lng: pin.lng,
      locationMethod: 'map',
      note: 'Street lights out',
    })
    expect(onOutageSaved).toHaveBeenCalledWith(created)
    expect(result.current.state).toEqual({ step: 'done', outage: created, result: 'reported' })
  })

  it('does not submit an invalid report', async () => {
    const { result } = setup([])
    await continueWithPin(result)
    await act(() => result.current.submitReport('a'.repeat(1000)))
    expect(service.submitReport).not.toHaveBeenCalled()
    expect(result.current.state.step).toBe('details')
  })

  it('keeps the form open with an error if submitting fails', async () => {
    service.submitReport.mockRejectedValue(new Error('Server down'))
    const { result } = setup([])
    await continueWithPin(result)
    await act(() => result.current.submitReport(''))
    expect(result.current.state).toMatchObject({
      step: 'details',
      submitting: false,
      error: 'Server down',
    })
  })

  it('sends the same ID when a failed report is tried again', async () => {
    service.submitReport.mockRejectedValue(new Error('Server down'))
    const { result } = setup([])
    await continueWithPin(result)
    await act(() => result.current.submitReport(''))
    // Going back and forward again without moving the pin is still the same report.
    act(() => result.current.backToLocation())
    await act(() => result.current.continueFromLocation())
    await act(() => result.current.submitReport('Whole street'))

    const [first, second] = service.submitReport.mock.calls.map(([input]) => input.id)
    expect(first).toBeTruthy()
    expect(second).toBe(first)
  })

  it('uses a new ID for a different outage, or after starting again', async () => {
    service.confirmOutage.mockRejectedValue(new Error('Server down'))
    const { result } = setup([nearbyOutage, { ...nearbyOutage, id: 'other' }])
    await continueWithPin(result)
    await act(() => result.current.confirmExisting('nearby'))
    await act(() => result.current.confirmExisting('other'))
    await act(() => result.current.confirmExisting('nearby'))
    act(() => result.current.cancel())
    await continueWithPin(result)
    await act(() => result.current.confirmExisting('nearby'))

    const ids = service.confirmOutage.mock.calls.map(([, input]) => input.id)
    expect(ids).toHaveLength(4)
    expect(ids[2]).toBe(ids[0])
    expect(new Set(ids).size).toBe(3)
  })

  it('Cancel returns to idle from any step', async () => {
    const { result } = setup([nearbyOutage])
    await continueWithPin(result)
    act(() => result.current.cancel())
    expect(result.current.state).toEqual({ step: 'idle' })
  })
})
