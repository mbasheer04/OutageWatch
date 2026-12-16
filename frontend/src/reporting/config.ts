/**
 * Tunable values for the reporting flow, kept in one place.
 *
 * BACKEND: once the server does the nearby lookup, the radius should live
 * server-side, so the client and the dedup rules can't disagree.
 */

/** How close an ongoing outage must be to be offered as "is it this one?". */
export const NEARBY_RADIUS_M = 1000

/** Most nearby outages to offer at once (nearest first). */
export const MAX_NEARBY_CANDIDATES = 3

/** Longest note a user can attach to a report. */
export const MAX_NOTE_LENGTH = 280

/**
 * How long before the same browser can report or confirm again near the
 * same spot (within COOLDOWN_RADIUS_M).
 */
export const REPORT_COOLDOWN_MS = 10 * 60 * 1000

/**
 * How close counts as "the same spot" for the cooldown. Much smaller than
 * NEARBY_RADIUS_M: it should only catch repeat reports of one street.
 */
export const COOLDOWN_RADIUS_M = 100
