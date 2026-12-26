import { formatDistance } from '../../lib/geo'
import { displayStatusOf } from '../../outages/displayStatus'
import { SOURCE_LABEL, STATUS_LABEL } from '../../outages/markerStyle'
import type { NearbyOutage } from '../findNearbyOutages'

type NearbyOutagesStepProps = {
  candidates: NearbyOutage[]
  confirmingId: string | null
  error: string | null
  onConfirm: (id: string) => void
  onReportNew: () => void
  onBack: () => void
}

export function NearbyOutagesStep({
  candidates,
  confirmingId,
  error,
  onConfirm,
  onReportNew,
  onBack,
}: NearbyOutagesStepProps) {
  const isBusy = confirmingId != null
  const single = candidates.length === 1

  return (
    <div className="report-panel__column">
      <h2 className="report-panel__heading">
        {single ? 'Is It This Outage?' : 'Is It One of These?'}
      </h2>
      <p className="report-panel__text">
        {single
          ? 'An outage has already been reported near this spot.'
          : 'Outages have already been reported near this spot.'}
      </p>
      <ul className="nearby-list">
        {candidates.map(({ outage, distanceM }) => (
          <li key={outage.id} className="nearby-list__item">
            <div>
              <div className="nearby-list__name">{outage.areaLabel}</div>
              <div className="report-panel__detail">
                {SOURCE_LABEL[outage.source]} · {formatDistance(distanceM)} ·{' '}
                {outage.reportCount} {outage.reportCount === 1 ? 'Report' : 'Reports'}
                {displayStatusOf(outage) === 'possiblyOngoing' &&
                  ` · ${STATUS_LABEL.possiblyOngoing}`}
              </div>
            </div>
            <button
              type="button"
              className="report-panel__button report-panel__button--primary"
              onClick={() => onConfirm(outage.id)}
              disabled={isBusy}
            >
              {confirmingId === outage.id ? 'Confirming…' : "Yes, I'm Affected Too"}
            </button>
          </li>
        ))}
      </ul>
      {error != null && (
        <p className="report-panel__error" role="alert">
          {error}
        </p>
      )}
      <div className="report-panel__actions report-panel__actions--end">
        <button type="button" className="report-panel__button" onClick={onBack} disabled={isBusy}>
          Back
        </button>
        <button
          type="button"
          className="report-panel__button"
          onClick={onReportNew}
          disabled={isBusy}
        >
          No, Report a New One
        </button>
      </div>
    </div>
  )
}
