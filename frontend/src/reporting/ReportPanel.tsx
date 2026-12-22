import { useEffect } from 'react'
import { ChooseLocationStep } from './steps/ChooseLocationStep'
import { CooldownStep } from './steps/CooldownStep'
import { NearbyOutagesStep } from './steps/NearbyOutagesStep'
import { ReportDetailsStep } from './steps/ReportDetailsStep'
import { ReportDoneStep } from './steps/ReportDoneStep'
import type { useReportFlow } from './useReportFlow'
import './reporting.css'

type ReportPanelProps = {
  flow: ReturnType<typeof useReportFlow>
}

/** The panel shown while reporting. Renders the current step of the flow. */
export function ReportPanel({ flow }: ReportPanelProps) {
  const { state, cancel } = flow

  // Escape closes the panel at any step.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        cancel()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [cancel])

  let content
  switch (state.step) {
    case 'idle':
      return null
    case 'choosingLocation':
      content = (
        <ChooseLocationStep
          mode={state.mode}
          location={state.location}
          checking={state.checking}
          error={state.error}
          onLocationChange={flow.setLocation}
          onContinue={flow.continueFromLocation}
          onCancel={cancel}
        />
      )
      break
    case 'nearbyOutages':
      content = (
        <NearbyOutagesStep
          candidates={state.candidates}
          confirmingId={state.confirmingId}
          error={state.error}
          onConfirm={flow.confirmExisting}
          onReportNew={flow.reportNew}
          onBack={flow.backToLocation}
        />
      )
      break
    case 'details':
      content = (
        <ReportDetailsStep
          location={state.location}
          submitting={state.submitting}
          error={state.error}
          onSubmit={flow.submitReport}
          onBack={flow.backToLocation}
        />
      )
      break
    case 'cooldown':
      content = (
        <CooldownStep until={state.until} onBack={flow.backToLocation} onClose={cancel} />
      )
      break
    case 'done':
      content = (
        <ReportDoneStep outage={state.outage} result={state.result} onClose={cancel} />
      )
      break
  }

  return (
    <div className="report-panel" role="dialog" aria-label="Report a Power Cut">
      {content}
    </div>
  )
}
