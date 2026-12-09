import { LocateFixed, MapPin } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { MAX_NOTE_LENGTH } from '../config'
import type { PendingLocation } from '../useReportFlow'
import { hasErrors, validateReport } from '../validateReport'

type ReportDetailsStepProps = {
  location: PendingLocation
  submitting: boolean
  error: string | null
  onSubmit: (note: string) => void
  onBack: () => void
}

export function ReportDetailsStep({
  location,
  submitting,
  error,
  onSubmit,
  onBack,
}: ReportDetailsStepProps) {
  const [note, setNote] = useState('')
  const noteId = useId()
  const noteHelpId = useId()

  const errors = validateReport({ lat: location.lat, lng: location.lng, note })
  const invalid = hasErrors(errors)
  const remaining = MAX_NOTE_LENGTH - note.trim().length

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!invalid && !submitting) {
      onSubmit(note)
    }
  }

  const LocationIcon = location.method === 'device' ? LocateFixed : MapPin

  return (
    <form className="report-panel__column" onSubmit={handleSubmit} noValidate>
      <h2 className="report-panel__heading">Report a New Outage</h2>

      <div className="report-form__location">
        <LocationIcon className="report-panel__lead-icon" aria-hidden />
        <div>
          <div className="report-form__label">
            {location.method === 'device' ? 'Your Current Location' : 'Selected Location'}
          </div>
          <div className="report-panel__detail">
            {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
            {location.accuracyM != null && ` (±${Math.round(location.accuracyM)} m)`}
          </div>
        </div>
      </div>
      {errors.location != null && (
        <p className="report-panel__error" role="alert">
          {errors.location}
        </p>
      )}

      <div className="report-form__field">
        <label htmlFor={noteId} className="report-form__label">
          Note <span className="report-form__optional">(Optional)</span>
        </label>
        <textarea
          id={noteId}
          className="report-form__textarea"
          rows={3}
          placeholder="e.g. Whole street is out, traffic lights down"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          disabled={submitting}
          aria-invalid={errors.note != null}
          aria-describedby={noteHelpId}
        />
        <div
          id={noteHelpId}
          className={`report-form__help${remaining < 0 ? ' report-form__help--error' : ''}`}
        >
          {errors.note ?? `${remaining} characters left`}
        </div>
      </div>

      {error != null && (
        <p className="report-panel__error" role="alert">
          {error}
        </p>
      )}

      <div className="report-panel__actions report-panel__actions--end">
        <button
          type="button"
          className="report-panel__button"
          onClick={onBack}
          disabled={submitting}
        >
          Back
        </button>
        <button
          type="submit"
          className="report-panel__button report-panel__button--primary"
          disabled={invalid || submitting}
        >
          {submitting ? 'Sending…' : 'Submit Report'}
        </button>
      </div>
    </form>
  )
}
