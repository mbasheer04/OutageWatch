import { OutageMap } from './map/OutageMap'
import { useOutages } from './outages/useOutages'
import { ReportButton } from './reporting/ReportButton'
import { ReportModeLayer } from './reporting/ReportModeLayer'
import { ReportPanel } from './reporting/ReportPanel'
import { useReportFlow } from './reporting/useReportFlow'

function App() {
  const { outages } = useOutages()
  const reportFlow = useReportFlow()
  const location =
    reportFlow.state.step === 'choosingLocation' ? reportFlow.state.location : null

  return (
    <div className="app">
      <OutageMap outages={outages}>
        <ReportModeLayer
          active={reportFlow.isReporting}
          location={location}
          onLocationChange={reportFlow.setLocation}
        />
      </OutageMap>
      {reportFlow.isReporting ? (
        <ReportPanel
          location={location}
          onLocationChange={reportFlow.setLocation}
          onCancel={reportFlow.cancel}
        />
      ) : (
        <ReportButton onClick={reportFlow.start} />
      )}
    </div>
  )
}

export default App
