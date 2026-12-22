import { Zap } from 'lucide-react'
import { useState } from 'react'
import type { BoundingBox } from './lib/geo'
import { LoadErrorBanner } from './map/LoadErrorBanner'
import { MapLegend } from './map/MapLegend'
import { OutageMap } from './map/OutageMap'
import { ViewportWatcher } from './map/ViewportWatcher'
import { useOutages } from './outages/useOutages'
import { ReportLauncher } from './reporting/ReportLauncher'
import { ReportModeLayer } from './reporting/ReportModeLayer'
import { ReportPanel } from './reporting/ReportPanel'
import { pendingLocationOf, useReportFlow } from './reporting/useReportFlow'

function App() {
  const [visibleArea, setVisibleArea] = useState<BoundingBox | null>(null)
  const { outages, isLoading, error, reload, saveOutage } = useOutages(visibleArea)
  const reportFlow = useReportFlow({ onOutageSaved: saveOutage })
  const { state } = reportFlow

  return (
    <div className="app">
      <header className="app-header">
        <span className="app-header__logo" aria-hidden>
          <Zap fill="currentColor" />
        </span>
        <h1 className="app-header__title">OutageWatch</h1>
      </header>

      {/* Map plus everything floating over it (launcher, panel). */}
      <main className="map-area">
        <OutageMap outages={outages}>
          <ViewportWatcher onChange={setVisibleArea} />
          <ReportModeLayer
            location={pendingLocationOf(state)}
            editable={state.step === 'choosingLocation'}
            candidates={state.step === 'nearbyOutages' ? state.candidates : []}
            onLocationChange={reportFlow.setLocation}
          />
        </OutageMap>
        <MapLegend />
        {error != null && !reportFlow.isReporting && (
          <LoadErrorBanner message={error} isRetrying={isLoading} onRetry={reload} />
        )}
        {reportFlow.isReporting ? (
          <ReportPanel flow={reportFlow} />
        ) : (
          <ReportLauncher onStart={reportFlow.start} />
        )}
      </main>
    </div>
  )
}

export default App
