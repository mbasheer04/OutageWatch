import { useCallback, useEffect, useState } from 'react'
import type { BoundingBox } from '../lib/geo'
import { reportService } from './reportService'
import type { Outage } from './types'

/** Loads the outages in `area`, and again whenever it changes. Null means not known yet. */
export function useOutages(area: BoundingBox | null) {
  const [outages, setOutages] = useState<Outage[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  /** Bumped to load the same area again. */
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (area == null) {
      return
    }
    // Cancelled when the area changes, so a slow old response can't
    // overwrite a newer one.
    const controller = new AbortController()

    async function load(visibleArea: BoundingBox) {
      setIsLoading(true)
      try {
        const loaded = await reportService.listOutages(visibleArea, controller.signal)
        if (!controller.signal.aborted) {
          setOutages(loaded)
          setError(null)
        }
      } catch (err) {
        // Keep showing the outages we already have.
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Couldn't load outages.")
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }
    void load(area)

    return () => controller.abort()
  }, [area, version])

  const reload = useCallback(() => setVersion((current) => current + 1), [])

  /**
   * Shows a new or changed outage straight away, then reloads. The reload also
   * replaces any request that started before the change and would undo it.
   */
  const saveOutage = useCallback(
    (saved: Outage) => {
      setOutages((current) => [...current.filter((outage) => outage.id !== saved.id), saved])
      reload()
    },
    [reload],
  )

  return { outages, isLoading, error, reload, saveOutage }
}
