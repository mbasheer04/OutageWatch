import { useCallback, useState } from 'react'
import { mockOutages } from './mock'
import type { Outage } from './types'

export function useOutages() {
  const [outages, setOutages] = useState<Outage[]>(mockOutages)

  const addOutage = useCallback((outage: Outage) => {
    setOutages((current) => [...current, outage])
  }, [])

  const updateOutage = useCallback((updated: Outage) => {
    setOutages((current) =>
      current.map((outage) => (outage.id === updated.id ? updated : outage)),
    )
  }, [])

  return { outages, addOutage, updateOutage }
}
