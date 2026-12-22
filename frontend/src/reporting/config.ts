/**
 * Tunable values for the reporting flow, kept in one place.
 *
 * BACKEND: once the server does the nearby lookup, the radius should live
 * server-side, so the client and the dedup rules can't disagree.
 */

/**
 * How close counts as "the same spot": a few houses. Used both to offer an
 * existing outage ("is it this one?") and to block repeat reports.
 *
 * Must match SAME_SPOT_RADIUS_M in backend/app/config.py, which refuses
 * confirmations from further away. Device locations can be off by more than
 * this in a built-up area, so neighbours may sometimes create separate outages.
 */
export const SAME_SPOT_RADIUS_M = 25

/** Most nearby outages to offer at once (nearest first). */
export const MAX_NEARBY_CANDIDATES = 3

/** Longest note a user can attach to a report. */
export const MAX_NOTE_LENGTH = 280

/**
 * How long before the same browser can report or confirm again near the
 * same spot (within SAME_SPOT_RADIUS_M).
 */
export const REPORT_COOLDOWN_MS = 10 * 60 * 1000
