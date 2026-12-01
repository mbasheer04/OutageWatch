import { OutageMap } from './map/OutageMap'
import { useOutages } from './outages/useOutages'
import { ReportButton } from './reporting/ReportButton'
import { ReportPanel } from './reporting/ReportPanel'
import { useReportFlow } from './reporting/useReportFlow'

function App() {
  const { outages } = useOutages()
  const reportFlow = useReportFlow()

  return (
    <div className="app">
      <OutageMap outages={outages} isReporting={reportFlow.isReporting} />
      {reportFlow.isReporting ? (
        <ReportPanel onCancel={reportFlow.cancel} />
      ) : (
        <ReportButton onClick={reportFlow.start} />
      )}
    </div>
  )
}

export default App
