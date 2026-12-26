import type { BoundingBox } from '../lib/geo'
import { httpReportService } from './httpReportService'
import type { Outage, OutageConfirmationInput, OutageReportInput } from './types'

/**
 * The frontend's only way to read or change outage data.
 *
 * UI code talks to this interface and never to HTTP directly, so the
 * implementation can be swapped without touching components.
 *
 * Each method maps to a FastAPI endpoint:
 *   listOutages(area)        -> GET  /outages?bbox=...
 *   submitReport(input)      -> POST /reports
 *   confirmOutage(id, input) -> POST /outages/{id}/confirmations
 */
export interface ReportService {
  /**
   * Outages inside an area, in no particular order. Can include some just outside it.
   * Pass a signal to cancel a request that's out of date.
   */
  listOutages(area: BoundingBox, signal?: AbortSignal): Promise<Outage[]>
  /** Creates a new community outage from a report and returns it. */
  submitReport(input: OutageReportInput): Promise<Outage>
  /** Records "I'm affected too" on an existing outage and returns the updated outage. */
  confirmOutage(id: string, input: OutageConfirmationInput): Promise<Outage>
}

/** The implementation the app uses. */
export const reportService: ReportService = httpReportService
