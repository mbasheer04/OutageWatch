import { distanceMeters, type LatLng } from '../lib/geo'
import { REPORT_COOLDOWN_MS, SAME_SPOT_RADIUS_M } from './config'

/**
 * TEMPORARY client-side duplicate limit (FR-014).
 *
 * Remembers this browser's recent reports and confirmations in localStorage
 * and refuses another one near the same spot until the cooldown ends.
 *
 * This only stops honest double-taps. Clearing storage, a private window or
 * calling the API directly gets around it. The API does limit how many reports
 * each IP address can send, but not repeats of the same spot.
 *
 * BACKEND: that needs a dedup check in Postgres (same submitter near the same
 * point within the window). This module can then just display its answer.
 */

const STORAGE_KEY = 'outagewatch.dev.recentSubmissions'

type Submission = LatLng & {
  /** ISO time of the report or confirmation. */
  at: string
}

function load(): Submission[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(parsed) ? (parsed as Submission[]) : []
  } catch {
    return []
  }
}

function isActive(submission: Submission, now: number): boolean {
  return now - Date.parse(submission.at) < REPORT_COOLDOWN_MS
}

/**
 * When this browser may next submit at `point`, or null if it can now.
 * Counts from the most recent nearby submission.
 */
export function cooldownUntil(point: LatLng, now = Date.now()): Date | null {
  const latest = load()
    .filter((s) => isActive(s, now) && distanceMeters(s, point) <= SAME_SPOT_RADIUS_M)
    .map((s) => Date.parse(s.at))
    .sort((a, b) => b - a)[0]
  return latest == null ? null : new Date(latest + REPORT_COOLDOWN_MS)
}

/** Records a report or confirmation at `point`. Drops expired entries. */
export function recordSubmission(point: LatLng, now = Date.now()): void {
  const kept = load().filter((s) => isActive(s, now))
  kept.push({ lat: point.lat, lng: point.lng, at: new Date(now).toISOString() })
  localStorage.setItem(STORAGE_KEY, JSON.stringify(kept))
}
