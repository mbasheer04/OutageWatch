import { LocateFixed, MapPin } from 'lucide-react'
import { useCallback, useEffect, useRef } from 'react'
import type { DeviceLocation } from '../../lib/geolocation'
import type { ReportLocationMethod } from '../../outages/types'
import { useDeviceLocation } from '../useDeviceLocation'
import type { PendingLocation } from '../useReportFlow'

type ChooseLocationStepProps = {
  mode: ReportLocationMethod
  location: PendingLocation | null
  /** True while looking up outages near the location. */
  checking: boolean
  error: string | null
  onLocationChange: (location: PendingLocation) => void
  onContinue: () => void
  onCancel: () => void
}

export function ChooseLocationStep({
  mode,
  location,
  checking,
  error,
  onLocationChange,
  onContinue,
  onCancel,
}: ChooseLocationStepProps) {
  const handleLocated = useCallback(
    ({ lat, lng, accuracyM }: DeviceLocation) =>
      onLocationChange({ lat, lng, accuracyM, method: 'device' }),
    [onLocationChange],
  )
  const deviceLocation = useDeviceLocation(handleLocated)
  const isLocating = deviceLocation.status === 'locating'
  const errorMessage = error ?? deviceLocation.error

  // "Use Current Location": ask for the device location as soon as the step
  // opens. The ref stops StrictMode's double effect run from asking twice.
  const requested = useRef(false)
  const { locate } = deviceLocation
  useEffect(() => {
    if (mode === 'device' && !requested.current) {
      requested.current = true
      void locate()
    }
  }, [mode, locate])

  let message: string
  if (isLocating) {
    message = 'Finding your location…'
  } else if (deviceLocation.error != null) {
    message = 'Tap the map to choose the spot instead.'
  } else if (location == null) {
    message = 'Tap the map where the power is out.'
  } else {
    message = 'Drag the pin to adjust, or tap somewhere else.'
  }

  const Icon = mode === 'device' && deviceLocation.error == null ? LocateFixed : MapPin

  return (
    <div className="report-panel__row">
      <Icon
        className={`report-panel__lead-icon${isLocating ? ' report-panel__lead-icon--pulse' : ''}`}
        aria-hidden
      />
      <div className="report-panel__body">
        {errorMessage != null && (
          <p className="report-panel__error" role="alert">
            {errorMessage}
          </p>
        )}
        <p className="report-panel__text" aria-live="polite">
          {message}
        </p>
        {location != null && (
          <p className="report-panel__detail">
            {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
            {location.accuracyM != null && ` (±${Math.round(location.accuracyM)} m)`}
          </p>
        )}
      </div>
      <div className="report-panel__actions">
        <button type="button" className="report-panel__button" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="report-panel__button report-panel__button--primary"
          onClick={onContinue}
          disabled={location == null || isLocating || checking}
        >
          {checking ? 'Checking…' : 'Continue'}
        </button>
      </div>
    </div>
  )
}
