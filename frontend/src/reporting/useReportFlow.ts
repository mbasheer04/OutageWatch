import { useCallback, useState } from 'react'
import { reportService } from '../outages/reportService'
import type { Outage, ReportLocationMethod } from '../outages/types'
import { findNearbyOutages, type NearbyOutage } from './findNearbyOutages'

/** The location the user has picked but not yet submitted. */
export type PendingLocation = {
  lat: number
  lng: number
  method: ReportLocationMethod
  /** Only set for device locations: the browser's accuracy radius in metres. */
  accuracyM?: number
}

/**
 * Where the user is in the "report a power cut" flow.
 *
 *   idle -> choosingLocation -> nearbyOutages -> done   (confirmed an existing outage)
 *                            \        |
 *                             \       v
 *                              -> details               (new report; form is Step 7)
 */
export type ReportFlowState =
  | { step: 'idle' }
  | { step: 'choosingLocation'; location: PendingLocation | null }
  | {
      step: 'nearbyOutages'
      location: PendingLocation
      candidates: NearbyOutage[]
      /** The outage being confirmed right now, if a request is in flight. */
      confirmingId: string | null
      error: string | null
    }
  | { step: 'details'; location: PendingLocation }
  | { step: 'done'; outage: Outage }

/** The pending location for the steps that have one. */
export function pendingLocationOf(state: ReportFlowState): PendingLocation | null {
  switch (state.step) {
    case 'choosingLocation':
    case 'nearbyOutages':
    case 'details':
      return state.location
    default:
      return null
  }
}

type UseReportFlowOptions = {
  outages: Outage[]
  /** Called with the server's copy of an outage after it changes. */
  onOutageUpdated: (outage: Outage) => void
}

export function useReportFlow({ outages, onOutageUpdated }: UseReportFlowOptions) {
  const [state, setState] = useState<ReportFlowState>({ step: 'idle' })

  const start = useCallback(
    () => setState({ step: 'choosingLocation', location: null }),
    [],
  )
  const cancel = useCallback(() => setState({ step: 'idle' }), [])

  /**
   * Sets or replaces the pending location. Ignored if the user has left the
   * location step (e.g. a slow device-location result after Cancel).
   */
  const setLocation = useCallback((location: PendingLocation) => {
    setState((current) =>
      current.step === 'choosingLocation' ? { ...current, location } : current,
    )
  }, [])

  /** Moves on from the chosen location: offer nearby outages first, if any. */
  const continueFromLocation = useCallback(() => {
    if (state.step !== 'choosingLocation' || state.location == null) {
      return
    }
    const candidates = findNearbyOutages(outages, state.location)
    setState(
      candidates.length > 0
        ? {
            step: 'nearbyOutages',
            location: state.location,
            candidates,
            confirmingId: null,
            error: null,
          }
        : { step: 'details', location: state.location },
    )
  }, [state, outages])

  /** Goes back to adjusting the location, keeping the current pin. */
  const backToLocation = useCallback(() => {
    setState((current) => {
      const location = pendingLocationOf(current)
      return location == null ? current : { step: 'choosingLocation', location }
    })
  }, [])

  /** "None of these": carry on to a new report. */
  const reportNew = useCallback(() => {
    setState((current) =>
      current.step === 'nearbyOutages'
        ? { step: 'details', location: current.location }
        : current,
    )
  }, [])

  /** "Yes, I'm affected too" on one of the nearby outages. */
  const confirmExisting = useCallback(
    async (id: string) => {
      setState((current) =>
        current.step === 'nearbyOutages' && current.confirmingId == null
          ? { ...current, confirmingId: id, error: null }
          : current,
      )
      try {
        const updated = await reportService.confirmOutage(id)
        // Update the map even if the user has closed the panel meanwhile:
        // the confirmation has been recorded either way.
        onOutageUpdated(updated)
        setState((current) =>
          current.step === 'nearbyOutages' && current.confirmingId === id
            ? { step: 'done', outage: updated }
            : current,
        )
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Couldn't confirm that outage."
        setState((current) =>
          current.step === 'nearbyOutages' && current.confirmingId === id
            ? { ...current, confirmingId: null, error: message }
            : current,
        )
      }
    },
    [onOutageUpdated],
  )

  return {
    state,
    isReporting: state.step !== 'idle',
    start,
    cancel,
    setLocation,
    continueFromLocation,
    backToLocation,
    reportNew,
    confirmExisting,
  }
}
