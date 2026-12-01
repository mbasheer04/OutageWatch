import { OutageMap } from './map/OutageMap'
import { useOutages } from './outages/useOutages'
import { ReportButton } from './reporting/ReportButton'
import { ReportModeLayer } from './reporting/ReportModeLayer'
import { ReportPanel } from './reporting/ReportPanel'
import { pendingLocationOf, useReportFlow } from './reporting/useReportFlow'

function App() {
  const { outages, updateOutage } = useOutages()
  const reportFlow = useReportFlow({ outages, onOutageUpdated: updateOutage })
  const { state } = reportFlow

  return (
    <div className="app">
      <OutageMap outages={outages}>
        <ReportModeLayer
          location={pendingLocationOf(state)}
          editable={state.step === 'choosingLocation'}
          candidates={state.step === 'nearbyOutages' ? state.candidates : []}
          onLocationChange={reportFlow.setLocation}
        />
      </OutageMap>
      {reportFlow.isReporting ? (
        <ReportPanel flow={reportFlow} />
      ) : (
        <ReportButton onClick={reportFlow.start} />
      )}
    </div>
  )
}

export default App
