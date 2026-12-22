import { clampBounds, containsBounds, padBounds, type BoundingBox } from '../lib/geo'

/** How much to load beyond each edge of the screen (0.75 = three quarters of a screen). */
const LOAD_MARGIN = 0.75

/** Load again once less than this much spare area is left beyond any edge. */
const MIN_SPARE_MARGIN = 0.25

/** Moving the map after this long reloads the area, to pick up other people's reports. */
export const MAX_AGE_MS = 60_000

export type LoadedArea = {
  area: BoundingBox
  /** When it was requested (ms since epoch). */
  at: number
}

/**
 * The area to load now, or null if what's already loaded will do.
 *
 * Loading well past the screen, and again before that runs out, means outages
 * are usually there before the user reaches them.
 */
export function areaToLoad(
  visible: BoundingBox,
  loaded: LoadedArea | null,
  now: number,
): BoundingBox | null {
  // Clamp both boxes the same way. Otherwise a fully zoomed-out view would
  // always look bigger than what's loaded, and reload on every movement.
  const needed = clampBounds(padBounds(visible, MIN_SPARE_MARGIN))
  if (loaded != null && now - loaded.at < MAX_AGE_MS && containsBounds(loaded.area, needed)) {
    return null
  }
  return clampBounds(padBounds(visible, LOAD_MARGIN))
}
