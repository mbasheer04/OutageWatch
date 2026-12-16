import { mockOutages } from './mock'
import type { ReportService } from './reportService'
import type { Outage, OutageConfirmationInput, OutageReportInput } from './types'

/**
 * TEMPORARY development stand-in for the backend.
 *
 * Mock outages act as the "official" data. Anything the user does (new reports,
 * confirmations) is saved in localStorage so it survives a page refresh.
 * Only the user's own changes are stored, so edits to mock.ts still show up.
 *
 * BACKEND: everything here moves server-side. In particular this does no
 * validation, rate limiting or deduplication; the real API must.
 */

const STORAGE_KEY = 'outagewatch.dev.reports'

/** Fake network delay, so loading states get exercised during development. */
const SIMULATED_LATENCY_MS = 300

type LocalState = {
  /** Community outages created by reports from this browser. */
  reportedOutages: Outage[]
  /** Confirmations from this browser, keyed by outage id. */
  confirmations: Record<string, number>
  /** When each confirmed outage was last confirmed, keyed by outage id. */
  confirmedAt: Record<string, string>
}

const EMPTY_STATE: LocalState = {
  reportedOutages: [],
  confirmations: {},
  confirmedAt: {},
}

function loadState(): LocalState {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (raw == null) {
    return EMPTY_STATE
  }
  try {
    return { ...EMPTY_STATE, ...(JSON.parse(raw) as Partial<LocalState>) }
  } catch {
    // Corrupt or outdated data: start fresh rather than break the app.
    localStorage.removeItem(STORAGE_KEY)
    return EMPTY_STATE
  }
}

function saveState(state: LocalState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}

function delay(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, SIMULATED_LATENCY_MS))
}

/** Applies this browser's confirmations on top of an outage. */
function withConfirmations(outage: Outage, state: LocalState): Outage {
  const extra = state.confirmations[outage.id] ?? 0
  if (extra === 0) {
    return outage
  }
  return {
    ...outage,
    reportCount: outage.reportCount + extra,
    lastUpdatedAt: state.confirmedAt[outage.id] ?? outage.lastUpdatedAt,
  }
}

/** Mock + reported outages, before this browser's confirmations are applied. */
function baseOutages(state: LocalState): Outage[] {
  return [...mockOutages, ...state.reportedOutages]
}

function baseOutage(id: string, state: LocalState): Outage | undefined {
  return baseOutages(state).find((outage) => outage.id === id)
}

function allOutages(state: LocalState): Outage[] {
  return baseOutages(state).map((outage) => withConfirmations(outage, state))
}

export const localReportService: ReportService = {
  async listOutages() {
    await delay()
    return allOutages(loadState())
  },

  async submitReport(input: OutageReportInput) {
    await delay()
    const now = new Date().toISOString()
    const outage: Outage = {
      // BACKEND: the server assigns ids.
      id: crypto.randomUUID(),
      lat: input.lat,
      lng: input.lng,
      status: 'ongoing',
      source: 'community',
      // BACKEND: the server should reverse-geocode a real area name
      // (or match the point to a utility's service area).
      areaLabel: `Reported location (${input.lat.toFixed(4)}, ${input.lng.toFixed(4)})`,
      startedAt: now,
      lastUpdatedAt: now,
      estimatedRestoreAt: null,
      reportCount: 1,
    }
    const state = loadState()
    saveState({ ...state, reportedOutages: [...state.reportedOutages, outage] })
    return outage
  },

  // The location is unused locally. BACKEND: the server should check it is
  // near the outage, run the cooldown check on it, and store it in `reports`.
  async confirmOutage(id: string, _input: OutageConfirmationInput) {
    await delay()
    const state = loadState()
    const outage = baseOutage(id, state)
    if (outage == null) {
      throw new Error(`Outage ${id} not found`)
    }
    if (outage.status !== 'ongoing') {
      throw new Error(`Outage ${id} has already been restored`)
    }
    const now = new Date().toISOString()
    const next: LocalState = {
      ...state,
      confirmations: {
        ...state.confirmations,
        [id]: (state.confirmations[id] ?? 0) + 1,
      },
      confirmedAt: { ...state.confirmedAt, [id]: now },
    }
    saveState(next)
    return withConfirmations(outage, next)
  },
}
