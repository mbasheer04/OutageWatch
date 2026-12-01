import type { Outage } from '../../outages/types'

type ReportDoneStepProps = {
  outage: Outage
  onClose: () => void
}

export function ReportDoneStep({ outage, onClose }: ReportDoneStepProps) {
  return (
    <div className="report-panel__column">
      <h2 className="report-panel__heading">Thanks for Reporting</h2>
      <p className="report-panel__text" role="status">
        You've been added to {outage.areaLabel}. It now has {outage.reportCount}{' '}
        {outage.reportCount === 1 ? 'report' : 'reports'}.
      </p>
      <div className="report-panel__actions report-panel__actions--end">
        <button
          type="button"
          className="report-panel__button report-panel__button--primary"
          onClick={onClose}
        >
          Done
        </button>
      </div>
    </div>
  )
}
