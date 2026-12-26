import { useCallback, useRef, useState } from 'react'
import { boundsAround } from '../lib/geo'
import { reportService } from '../outages/reportService'
import type { Outage, ReportLocationMethod } from '../outages/types'
import { SAME_SPOT_RADIUS_M } from './config'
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
      /** True while looking up outages near the location. */
      checking: boolean
      error: string | null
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
  /** Called with the server's copy of an outage after it's reported or confirmed. */
  onOutageSaved: (outage: Outage) => void
}

export function useReportFlow({ onOutageSaved }: UseReportFlowOptions) {
  const [state, setState] = useState<ReportFlowState>({ step: 'idle' })
  /** The ID of everything sent since the user started reporting. */
  const reportIds = useRef(new Map<string, string>())

  /**
   * The same ID each time the user sends the same thing, so that trying again after
   * an error can't save it twice. A different place or outage gets a new one.
   */
  const reportIdFor = useCallback((target: string, { lat, lng }: PendingLocation) => {
    const key = `${target} ${lat},${lng}`
    const id = reportIds.current.get(key) ?? crypto.randomUUID()
    reportIds.current.set(key, id)
    return id
  }, [])

  const start = useCallback((mode: ReportLocationMethod) => {
    reportIds.current.clear()
    setState({
      step: 'choosingLocation',
      mode,
      location: null,
      checking: false,
      error: null,
    })
  }, [])
  const cancel = useCallback(() => setState({ step: 'idle' }), [])

  /**
   * Sets or replaces the pending location. Ignored if the user has left the
   * location step (e.g. a slow device-location result after Cancel). Moving
   * the pin also abandons a nearby check for the old spot.
   */
  const setLocation = useCallback((location: PendingLocation) => {
    setState((current) =>
      current.step === 'choosingLocation'
        ? { ...current, location, checking: false, error: null }
        : current,
    )
  }, [])

  /** Moves on from the chosen location: offer nearby outages first, if any. */
  const continueFromLocation = useCallback(async () => {
    if (state.step !== 'choosingLocation' || state.location == null || state.checking) {
      return
    }
    const { location } = state
    const until = cooldownUntil(location)
    if (until != null) {
      setState({ step: 'cooldown', location, until: until.toISOString() })
      return
    }

    // Applies the result only if the user is still waiting on this location.
    const finish = (next: ReportFlowState) =>
      setState((current) =>
        current.step === 'choosingLocation' && current.checking && current.location === location
          ? next
          : current,
      )

    setState({ ...state, checking: true, error: null })
    try {
      // Ask the server rather than using the map's outages: those only cover
      // the visible area, so one just off screen would be missed.
      const outages = await reportService.listOutages(boundsAround(location, SAME_SPOT_RADIUS_M))
      const candidates = findNearbyOutages(outages, location)
      finish(
        candidates.length > 0
          ? { step: 'nearbyOutages', location, candidates, confirmingId: null, error: null }
          : { step: 'details', location, submitting: false, error: null },
      )
    } catch (err) {
      const message = err instanceof Error ? err.message : "Couldn't check for nearby outages."
      finish({ ...state, checking: false, error: message })
    }
  }, [state])

  /**
   * Goes back to adjusting the location, keeping the current pin. Uses map
   * mode so the device isn't asked for its location again.
   */
  const backToLocation = useCallback(() => {
    setState((current) => {
      const location = pendingLocationOf(current)
      return location == null
        ? current
        : { step: 'choosingLocation', mode: 'map', location, checking: false, error: null }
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
          id: reportIdFor(id, location),
          lat: location.lat,
          lng: location.lng,
          locationMethod: location.method,
        })
        recordSubmission(location)
        // Update the map even if the user has closed the panel meanwhile:
        // the confirmation has been recorded either way.
        onOutageSaved(updated)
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
    [state, onOutageSaved, reportIdFor],
  )

  /** Sends a new report from the details step. */
  const submitReport = useCallback(
    async (note: string) => {
      if (state.step !== 'details' || state.submitting) {
        return
      }
      const { location } = state
      const input = {
        id: reportIdFor('new', location),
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
        onOutageSaved(created)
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
    [state, onOutageSaved, reportIdFor],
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
