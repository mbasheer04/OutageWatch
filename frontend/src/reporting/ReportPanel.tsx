import { useCallback, useEffect } from 'react'
import type { DeviceLocation } from '../lib/geolocation'
import { useDeviceLocation } from './useDeviceLocation'
import type { PendingLocation } from './useReportFlow'
import './reporting.css'

type ReportPanelProps = {
  location: PendingLocation | null
  onLocationChange: (location: PendingLocation) => void
  onCancel: () => void
}

export function ReportPanel({ location, onLocationChange, onCancel }: ReportPanelProps) {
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

  const handleLocated = useCallback(
    ({ lat, lng, accuracyM }: DeviceLocation) =>
      onLocationChange({ lat, lng, accuracyM, method: 'device' }),
    [onLocationChange],
  )
  const deviceLocation = useDeviceLocation(handleLocated)
  const isLocating = deviceLocation.status === 'locating'

  return (
    <div className="report-panel" role="dialog" aria-label="Report a Power Cut">
      <div className="report-panel__body">
        <p className="report-panel__text">
          {location == null
            ? 'Tap the map where the power is out, or use your location.'
            : 'Drag the pin to adjust, or tap somewhere else on the map.'}
        </p>
        {location != null && (
          <p className="report-panel__detail">
            {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
            {location.accuracyM != null && ` (±${Math.round(location.accuracyM)} m)`}
          </p>
        )}
        {deviceLocation.error != null && (
          <p className="report-panel__error" role="alert">
            {deviceLocation.error} You can tap the map instead.
          </p>
        )}
      </div>
      <div className="report-panel__actions">
        <button
          type="button"
          className="report-panel__button"
          onClick={deviceLocation.locate}
          disabled={isLocating}
        >
          {isLocating ? 'Locating…' : 'Use My Location'}
        </button>
        {/* Step 6: "Continue" button goes here once a location is chosen. */}
        <button type="button" className="report-panel__button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  )
}
