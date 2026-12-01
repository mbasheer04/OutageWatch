import { useCallback, useState } from 'react'
import type { ReportLocationMethod } from '../outages/types'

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
 * Later steps add more states here (the "is it this outage?" check, the form,
 * submitting).
 */
export type ReportFlowState =
  | { step: 'idle' }
  | { step: 'choosingLocation'; location: PendingLocation | null }

export function useReportFlow() {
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

  return { state, isReporting: state.step !== 'idle', start, cancel, setLocation }
}
