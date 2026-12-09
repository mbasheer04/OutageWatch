import type { OutageReportInput } from '../outages/types'
import { MAX_NOTE_LENGTH } from './config'

export type ReportErrors = Partial<Record<'location' | 'note', string>>

/**
 * Checks a report before it's submitted. Returns an empty object if valid.
 *
 * BACKEND: this is only for quick feedback in the browser. Anyone can skip it
 * by calling the API directly, so FastAPI must run the same checks (e.g. in
 * the Pydantic model for POST /reports) and reject bad input with a 422.
 */
export function validateReport(input: Partial<OutageReportInput>): ReportErrors {
  const errors: ReportErrors = {}

  const { lat, lng } = input
  if (lat == null || lng == null) {
    errors.location = 'Choose a location on the map.'
  } else if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    errors.location = "That location isn't valid. Go back and choose it again."
  }

  if (input.note != null && input.note.trim().length > MAX_NOTE_LENGTH) {
    errors.note = `Keep the note to ${MAX_NOTE_LENGTH} characters or fewer.`
  }

  return errors
}

export function hasErrors(errors: ReportErrors): boolean {
  return Object.keys(errors).length > 0
}

/** Trims the note and drops it if empty, so blank notes aren't stored. */
export function normaliseNote(note: string): string | undefined {
  const trimmed = note.trim()
  return trimmed === '' ? undefined : trimmed
}
