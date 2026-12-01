import { useEffect } from 'react'
import './reporting.css'

type ReportPanelProps = {
  onCancel: () => void
}

export function ReportPanel({ onCancel }: ReportPanelProps) {
  // Escape leaves report mode.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onCancel()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onCancel])

  return (
    <div className="report-panel" role="dialog" aria-label="Report a power cut">
      <p className="report-panel__text">
        Tap the map where the power is out, or use your location.
      </p>
      {/* Step 5: "Use my location" button goes here. */}
      <button type="button" className="report-panel__cancel" onClick={onCancel}>
        Cancel
      </button>
    </div>
  )
}
