import { MapContainer, TileLayer } from 'react-leaflet'

function App() {
  return (
    <MapContainer
      center={[39.8283, -98.5795]}
      zoom={4}
      className="map"
      attributionControl={false}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
    </MapContainer>
  )
}

export default App
