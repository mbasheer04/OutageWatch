type ReportDetailsStepProps = {
  onBack: () => void
  onCancel: () => void
}

/**
 * Placeholder until Step 7, which turns this into the report form
 * (optional note, validation, Submit).
 */
export function ReportDetailsStep({ onBack, onCancel }: ReportDetailsStepProps) {
  return (
    <div className="report-panel__column">
      <h2 className="report-panel__heading">Report a New Outage</h2>
      <p className="report-panel__text">The report form isn't built yet (Step 7).</p>
      <div className="report-panel__actions report-panel__actions--end">
        <button type="button" className="report-panel__button" onClick={onBack}>
          Back
        </button>
        <button type="button" className="report-panel__button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  )
}
