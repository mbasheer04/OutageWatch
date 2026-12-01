import { useCallback, useState } from 'react'

/**
 * Where the user is in the "report a power cut" flow.
 *
 * Later steps add more states here (a chosen location, the "is it this
 * outage?" check, the form, submitting).
 */
export type ReportFlowState =
  | { step: 'idle' }
  | { step: 'choosingLocation' }

export function useReportFlow() {
  const [state, setState] = useState<ReportFlowState>({ step: 'idle' })

  const start = useCallback(() => setState({ step: 'choosingLocation' }), [])
  const cancel = useCallback(() => setState({ step: 'idle' }), [])

  return { state, isReporting: state.step !== 'idle', start, cancel }
}
