import { OutageMap } from './map/OutageMap'
import { useOutages } from './outages/useOutages'

function App() {
  const { outages } = useOutages()

  return <OutageMap outages={outages} />
}

export default App
