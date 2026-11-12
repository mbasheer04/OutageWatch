export type OutageSource = 'official' | 'community'

type OutageBase = {
  id: string
  lat: number
  lng: number
  source: OutageSource
  areaLabel: string
  startedAt: string
  lastUpdatedAt: string
}

export type OngoingOutage = OutageBase & {
  status: 'ongoing'
  estimatedRestoreAt: string | null
}

export type RestoredOutage = OutageBase & {
  status: 'restored'
  restoredAt: string
}

export type Outage = OngoingOutage | RestoredOutage
