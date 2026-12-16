import { localReportService } from './localReportService'
import type { Outage, OutageConfirmationInput, OutageReportInput } from './types'

/**
 * The frontend's only way to read or change outage data.
 *
 * UI code talks to this interface and never to storage or HTTP directly, so
 * the implementation can be swapped without touching components.
 *
 * BACKEND: each method maps to a future FastAPI endpoint:
 *   listOutages()      -> GET  /outages        (later: ?bbox=... for the visible map area)
 *   submitReport(input) -> POST /reports
 *   confirmOutage(id, input) -> POST /outages/{id}/confirmations  (body: the user's location)
 */
export interface ReportService {
  listOutages(): Promise<Outage[]>
  /** Creates a new community outage from a report and returns it. */
  submitReport(input: OutageReportInput): Promise<Outage>
  /** Records "I'm affected too" on an existing outage and returns the updated outage. */
  confirmOutage(id: string, input: OutageConfirmationInput): Promise<Outage>
}

/**
 * The implementation the app uses.
 *
 * BACKEND: replace with an HTTP implementation once the API exists.
 */
export const reportService: ReportService = localReportService
