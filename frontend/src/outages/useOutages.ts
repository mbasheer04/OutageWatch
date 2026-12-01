import { useCallback, useEffect, useState } from 'react'
import { reportService } from './reportService'
import type { Outage } from './types'

export function useOutages() {
  const [outages, setOutages] = useState<Outage[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // Ignore the result if the component unmounts (or StrictMode re-runs the
    // effect) before the request finishes.
    let cancelled = false

    reportService
      .listOutages()
      .then((loaded) => {
        if (!cancelled) {
          setOutages(loaded)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load outages')
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

  const addOutage = useCallback((outage: Outage) => {
    setOutages((current) => [...current, outage])
  }, [])

  const updateOutage = useCallback((updated: Outage) => {
    setOutages((current) =>
      current.map((outage) => (outage.id === updated.id ? updated : outage)),
    )
  }, [])

  return { outages, isLoading, error, addOutage, updateOutage }
}
