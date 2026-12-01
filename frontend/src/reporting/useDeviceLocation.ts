import { useCallback, useEffect, useRef, useState } from 'react'
import { DeviceLocationError, getDeviceLocation, type DeviceLocation } from '../lib/geolocation'

type Status = 'idle' | 'locating' | 'error'

/** Wraps getDeviceLocation() with loading and error state for the UI. */
export function useDeviceLocation(onLocated: (location: DeviceLocation) => void) {
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState<string | null>(null)

  // Don't update state after unmount (e.g. the user cancelled mid-request).
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const locate = useCallback(async () => {
    setStatus('locating')
    setError(null)
    try {
      const location = await getDeviceLocation()
      if (!mounted.current) return
      setStatus('idle')
      onLocated(location)
    } catch (err) {
      if (!mounted.current) return
      setStatus('error')
      setError(err instanceof DeviceLocationError ? err.message : "Couldn't get your location.")
    }
  }, [onLocated])

  return { status, error, locate }
}
