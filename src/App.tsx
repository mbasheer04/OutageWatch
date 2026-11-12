import { OutageMap } from './map/OutageMap'
import { mockOutages } from './outages/mock'

function App() {
  return <OutageMap outages={mockOutages} />
}

export default App
