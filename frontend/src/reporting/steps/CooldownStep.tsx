import { Clock } from 'lucide-react'

type CooldownStepProps = {
  /** ISO time when the user can report near here again. */
  until: string
  onBack: () => void
  onClose: () => void
}

export function CooldownStep({ until, onBack, onClose }: CooldownStepProps) {
  const time = new Date(until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  return (
    <div className="report-panel__column">
      <div className="report-form__location">
        <Clock className="report-panel__lead-icon" aria-hidden />
        <h2 className="report-panel__heading">Already Reported Nearby</h2>
      </div>
      <p className="report-panel__text" role="status">
        You've recently reported a power cut near this spot. You can report here again
        after {time}.
      </p>
      <div className="report-panel__actions report-panel__actions--end">
        <button type="button" className="report-panel__button" onClick={onBack}>
          Choose Another Spot
        </button>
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
