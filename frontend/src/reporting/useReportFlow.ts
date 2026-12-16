import { useCallback, useState } from 'react'
import { reportService } from '../outages/reportService'
import type { Outage, ReportLocationMethod } from '../outages/types'
import { cooldownUntil, recordSubmission } from './cooldown'
import { findNearbyOutages, type NearbyOutage } from './findNearbyOutages'
import { hasErrors, normaliseNote, validateReport } from './validateReport'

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
 *                              -> details -> done       (submitted a new report)
 *                             *                             -> cooldown               (reported here too recently)
 */
export type ReportFlowState =
  | { step: 'idle' }
  | {
      step: 'choosingLocation'
      /** How the user chose to pick the spot: device location or tapping the map. */
      mode: ReportLocationMethod
      location: PendingLocation | null
    }
  | {
      step: 'nearbyOutages'
      location: PendingLocation
      candidates: NearbyOutage[]
      /** The outage being confirmed right now, if a request is in flight. */
      confirmingId: string | null
      error: string | null
    }
  | {
      step: 'details'
      location: PendingLocation
      /** True while the report is being sent. */
      submitting: boolean
      error: string | null
    }
  | { step: 'done'; outage: Outage; result: 'confirmed' | 'reported' }
  | {
      step: 'cooldown'
      location: PendingLocation
      /** ISO time when this browser can report near here again. */
      until: string
    }

/** The pending location for the steps that have one. */
export function pendingLocationOf(state: ReportFlowState): PendingLocation | null {
  switch (state.step) {
    case 'choosingLocation':
    case 'nearbyOutages':
    case 'details':
    case 'cooldown':
      return state.location
    default:
      return null
  }
}

type UseReportFlowOptions = {
  outages: Outage[]
  /** Called with the server's copy of a newly reported outage. */
  onOutageCreated: (outage: Outage) => void
  /** Called with the server's copy of an outage after it changes. */
  onOutageUpdated: (outage: Outage) => void
}

export function useReportFlow({
  outages,
  onOutageCreated,
  onOutageUpdated,
}: UseReportFlowOptions) {
  const [state, setState] = useState<ReportFlowState>({ step: 'idle' })

  const start = useCallback(
    (mode: ReportLocationMethod) =>
      setState({ step: 'choosingLocation', mode, location: null }),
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
    const until = cooldownUntil(state.location)
    if (until != null) {
      setState({ step: 'cooldown', location: state.location, until: until.toISOString() })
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
        : { step: 'details', location: state.location, submitting: false, error: null },
    )
  }, [state, outages])

  /**
   * Goes back to adjusting the location, keeping the current pin. Uses map
   * mode so the device isn't asked for its location again.
   */
  const backToLocation = useCallback(() => {
    setState((current) => {
      const location = pendingLocationOf(current)
      return location == null
        ? current
        : { step: 'choosingLocation', mode: 'map', location }
    })
  }, [])

  /** "None of these": carry on to a new report. */
  const reportNew = useCallback(() => {
    setState((current) =>
      current.step === 'nearbyOutages'
        ? { step: 'details', location: current.location, submitting: false, error: null }
        : current,
    )
  }, [])

  /** "Yes, I'm affected too" on one of the nearby outages. */
  const confirmExisting = useCallback(
    async (id: string) => {
      if (state.step !== 'nearbyOutages') {
        return
      }
      const { location } = state
      setState((current) =>
        current.step === 'nearbyOutages' && current.confirmingId == null
          ? { ...current, confirmingId: id, error: null }
          : current,
      )
      try {
        const updated = await reportService.confirmOutage(id, {
          lat: location.lat,
          lng: location.lng,
          locationMethod: location.method,
        })
        recordSubmission(location)
        // Update the map even if the user has closed the panel meanwhile:
        // the confirmation has been recorded either way.
        onOutageUpdated(updated)
        setState((current) =>
          current.step === 'nearbyOutages' && current.confirmingId === id
            ? { step: 'done', outage: updated, result: 'confirmed' }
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
    [state, onOutageUpdated],
  )

  /** Sends a new report from the details step. */
  const submitReport = useCallback(
    async (note: string) => {
      if (state.step !== 'details' || state.submitting) {
        return
      }
      const { location } = state
      const input = {
        lat: location.lat,
        lng: location.lng,
        locationMethod: location.method,
        note: normaliseNote(note),
      }
      // The form validates as you type; this is a last check before sending.
      if (hasErrors(validateReport(input))) {
        return
      }

      setState({ ...state, submitting: true, error: null })
      try {
        const created = await reportService.submitReport(input)
        recordSubmission(location)
        // Add it to the map even if the user closed the panel meanwhile.
        onOutageCreated(created)
        setState((current) =>
          current.step === 'details' && current.submitting
            ? { step: 'done', outage: created, result: 'reported' }
            : current,
        )
      } catch (err) {
        const message = err instanceof Error ? err.message : "Couldn't send your report."
        setState((current) =>
          current.step === 'details' && current.submitting
            ? { ...current, submitting: false, error: message }
            : current,
        )
      }
    },
    [state, onOutageCreated],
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
    submitReport,
  }
}
