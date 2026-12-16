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
const nearbyOutage = ongoing({ id: 'nearby', lat: pin.lat + 2 * ONE_TENTH_KM_LAT, lng: pin.lng })
const farOutage = ongoing({ id: 'far', lat: pin.lat + 1, lng: pin.lng })

function setup(outages: Outage[]) {
  const onOutageCreated = vi.fn()
  const onOutageUpdated = vi.fn()
  const hook = renderHook(() => useReportFlow({ outages, onOutageCreated, onOutageUpdated }))
  return { ...hook, onOutageCreated, onOutageUpdated }
}

/** Starts reporting, drops the pin and presses Continue. */
function continueWithPin(result: ReturnType<typeof setup>['result']) {
  act(() => result.current.start('map'))
  act(() => result.current.setLocation(pin))
  act(() => result.current.continueFromLocation())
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
    })
  })

  it('does nothing on Continue without a location', () => {
    const { result } = setup([])
    act(() => result.current.start('map'))
    act(() => result.current.continueFromLocation())
    expect(result.current.state.step).toBe('choosingLocation')
  })

  it('offers nearby outages after Continue', () => {
    const { result } = setup([nearbyOutage, farOutage])
    continueWithPin(result)
    const { state } = result.current
    expect(state.step).toBe('nearbyOutages')
    if (state.step === 'nearbyOutages') {
      expect(state.candidates.map((c) => c.outage.id)).toEqual(['nearby'])
    }
  })

  it('goes straight to the form when nothing is nearby', () => {
    const { result } = setup([farOutage])
    continueWithPin(result)
    expect(result.current.state.step).toBe('details')
  })

  it('shows the cooldown screen after a recent nearby submission', () => {
    recordSubmission(pin)
    const { result } = setup([nearbyOutage])
    continueWithPin(result)
    expect(result.current.state.step).toBe('cooldown')
  })

  it('Back keeps the pin and switches to map mode', () => {
    const { result } = setup([farOutage])
    act(() => result.current.start('device'))
    act(() => result.current.setLocation(pin))
    act(() => result.current.continueFromLocation())
    act(() => result.current.backToLocation())
    expect(result.current.state).toEqual({ step: 'choosingLocation', mode: 'map', location: pin })
  })

  it('confirming an outage updates the map, finishes and starts the cooldown', async () => {
    const updated = { ...nearbyOutage, reportCount: 1 }
    service.confirmOutage.mockResolvedValue(updated)
    const { result, onOutageUpdated } = setup([nearbyOutage])
    continueWithPin(result)

    await act(() => result.current.confirmExisting('nearby'))

    expect(service.confirmOutage).toHaveBeenCalledWith('nearby', {
      lat: pin.lat,
      lng: pin.lng,
      locationMethod: 'map',
    })
    expect(onOutageUpdated).toHaveBeenCalledWith(updated)
    expect(result.current.state).toEqual({ step: 'done', outage: updated, result: 'confirmed' })

    // A second attempt at the same spot now hits the cooldown.
    act(() => result.current.start('map'))
    act(() => result.current.setLocation(pin))
    act(() => result.current.continueFromLocation())
    expect(result.current.state.step).toBe('cooldown')
  })

  it('shows an error and stays put if confirming fails', async () => {
    service.confirmOutage.mockRejectedValue(new Error('Server down'))
    const { result, onOutageUpdated } = setup([nearbyOutage])
    continueWithPin(result)

    await act(() => result.current.confirmExisting('nearby'))

    expect(onOutageUpdated).not.toHaveBeenCalled()
    expect(result.current.state).toMatchObject({
      step: 'nearbyOutages',
      confirmingId: null,
      error: 'Server down',
    })
  })

  it('submits a new report with a trimmed note', async () => {
    const created = ongoing({ id: 'new', source: 'community', reportCount: 1 })
    service.submitReport.mockResolvedValue(created)
    const { result, onOutageCreated } = setup([])
    continueWithPin(result)

    await act(() => result.current.submitReport('  Street lights out  '))

    expect(service.submitReport).toHaveBeenCalledWith({
      lat: pin.lat,
      lng: pin.lng,
      locationMethod: 'map',
      note: 'Street lights out',
    })
    expect(onOutageCreated).toHaveBeenCalledWith(created)
    expect(result.current.state).toEqual({ step: 'done', outage: created, result: 'reported' })
  })

  it('does not submit an invalid report', async () => {
    const { result } = setup([])
    continueWithPin(result)
    await act(() => result.current.submitReport('a'.repeat(1000)))
    expect(service.submitReport).not.toHaveBeenCalled()
    expect(result.current.state.step).toBe('details')
  })

  it('keeps the form open with an error if submitting fails', async () => {
    service.submitReport.mockRejectedValue(new Error('Server down'))
    const { result } = setup([])
    continueWithPin(result)
    await act(() => result.current.submitReport(''))
    expect(result.current.state).toMatchObject({
      step: 'details',
      submitting: false,
      error: 'Server down',
    })
  })

  it('Cancel returns to idle from any step', () => {
    const { result } = setup([nearbyOutage])
    continueWithPin(result)
    act(() => result.current.cancel())
    expect(result.current.state).toEqual({ step: 'idle' })
  })
})
