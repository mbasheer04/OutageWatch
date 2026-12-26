export type OutageSource = 'official' | 'community'

type OutageBase = {
  id: string
  lat: number
  lng: number
  source: OutageSource
  areaLabel: string
  startedAt: string
  lastUpdatedAt: string
  /**
   * Number of community reports linked to this outage: the original report
   * (for community outages) plus every "I'm affected too" confirmation.
   * Official outages start at 0.
   */
  reportCount: number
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

/** How the user chose the report's location. */
export type ReportLocationMethod = 'map' | 'device'

/**
 * What the user submits when reporting a power cut.
 *
 * The request body of `POST /reports`. The server owns the contract (ReportIn
 * in backend/app/schemas.py); this type could later be generated from FastAPI's
 * OpenAPI schema.
 */
export type OutageReportInput = {
  /** A UUID made here. Send the same one when retrying, so it's only saved once. */
  id: string
  lat: number
  lng: number
  locationMethod: ReportLocationMethod
  /** Optional free text from the user, up to MAX_NOTE_LENGTH. */
  note?: string
}

/**
 * Where the user is when they say "I'm affected too" on an existing outage.
 *
 * The request body of `POST /outages/{id}/confirmations`. The server checks the
 * point is near the outage and stores it as a row in `reports`.
 */
export type OutageConfirmationInput = Omit<OutageReportInput, 'note'>
