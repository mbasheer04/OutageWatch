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
 * BACKEND: this is the request body of the future `POST /reports` endpoint.
 * The server will own the real contract (and its validation), and this type
 * should eventually be generated from FastAPI's OpenAPI schema.
 */
export type OutageReportInput = {
  lat: number
  lng: number
  locationMethod: ReportLocationMethod
  /** Optional free text from the user. Length cap is enforced in Step 7. */
  note?: string
}

/**
 * Where the user is when they say "I'm affected too" on an existing outage.
 *
 * BACKEND: request body of `POST /outages/{id}/confirmations`. The server
 * should check the point is near the outage (ST_DWithin), use it for the
 * duplicate/cooldown check, and store it as a row in `reports`.
 */
export type OutageConfirmationInput = Omit<OutageReportInput, 'note'>
