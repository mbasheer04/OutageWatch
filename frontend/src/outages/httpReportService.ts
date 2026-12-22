import type { BoundingBox } from '../lib/geo'
import type { ReportService } from './reportService'
import type { Outage, OutageConfirmationInput, OutageReportInput } from './types'

/** Where the FastAPI server is. Override with VITE_API_URL (see .env.example). */
const API_URL = (import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000').replace(/\/+$/, '')

const UNREACHABLE = "Couldn't reach OutageWatch. Check your connection and try again."
const SERVER_ERROR = 'Something went wrong on our side. Please try again.'

/** A message for the user from a failed response. The API sends {"detail": "..."}. */
async function errorMessage(response: Response): Promise<string> {
  if (response.status >= 500) {
    return SERVER_ERROR
  }
  const body: unknown = await response.json().catch(() => null)
  const detail =
    typeof body === 'object' && body != null && 'detail' in body ? body.detail : null
  // Validation errors send a list of field problems meant for developers.
  return typeof detail === 'string' ? detail : "That request wasn't valid. Please try again."
}

async function request(path: string, init: RequestInit = {}): Promise<unknown> {
  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, init)
  } catch (err) {
    // Cancelled on purpose: let the caller see that rather than a network error.
    if (init.signal?.aborted) {
      throw err
    }
    throw new Error(UNREACHABLE)
  }
  if (!response.ok) {
    throw new Error(await errorMessage(response))
  }
  return response.json()
}

function post(path: string, body: unknown): Promise<unknown> {
  return request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

/** Talks to the FastAPI backend. Response shapes are defined in backend/app/schemas.py. */
export const httpReportService: ReportService = {
  async listOutages({ minLng, minLat, maxLng, maxLat }: BoundingBox, signal?: AbortSignal) {
    const bbox = [minLng, minLat, maxLng, maxLat].join(',')
    return (await request(`/outages?${new URLSearchParams({ bbox })}`, { signal })) as Outage[]
  },

  async submitReport(input: OutageReportInput) {
    return (await post('/reports', input)) as Outage
  },

  async confirmOutage(id: string, input: OutageConfirmationInput) {
    return (await post(`/outages/${encodeURIComponent(id)}/confirmations`, input)) as Outage
  },
}
