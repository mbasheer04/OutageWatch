# Spec: Outage Reporting

> **Status:** Draft plan. Covers **FR-010 – FR-014** from [OutageWatch_FR.md](../OutageWatch_FR.md), and touches FR-005 / FR-017 (showing community reports differently from official data).

## Goal

Let a user report that they are experiencing a power cut at a location, either by picking a point on the map or by using their device location. Before creating a new report, the app should offer to confirm an existing nearby outage. New reports appear on the map as community-submitted outages.

## Where things stand today

- The app is frontend-only (React 19 + Vite + react-leaflet). There is no backend or persistence.
- Outages come from `frontend/src/outages/mock.ts` and are passed straight into `<OutageMap>` from `frontend/src/App.tsx`.
- `Outage` (`frontend/src/outages/types.ts`) already has a `source: 'official' | 'community'` field, but markers don't show it yet.

Because there's no backend, the plan builds the full reporting flow on the client first, behind a small data-access layer. A real API can then be swapped in later without touching the UI.

---

## Step-by-step plan

### Step 1: Move outage data into app state

- Add `frontend/src/outages/useOutages.ts`, a hook that holds the outage list in state, seeded from `mockOutages`.
- Expose `outages`, `addOutage(outage)` and `updateOutage(outage)`. These just store state. The report and confirmation logic lives in the service (Step 3), which returns the `Outage` the hook then stores.
- `App.tsx` uses the hook instead of importing `mockOutages` directly.
- **Done when:** the app looks and behaves exactly as before, but outages live in state.

### Step 2: Define the report model

- In `frontend/src/outages/types.ts`, add:
  ```ts
  export type OutageReportInput = {
    lat: number
    lng: number
    locationMethod: 'map' | 'device'
    note?: string            // optional free text, length-capped
  }
  ```
- Add `reportCount: number` to `OutageBase`: the number of community reports linked to the outage (the original report plus confirmations). Official outages start at 0, but people can still confirm them. Update the mock data to match.
- **Done when:** types compile and the mock data includes the new field.

### Step 3: Add a data-access layer

- Add `frontend/src/outages/reportService.ts` with a `ReportService` interface:
  - `listOutages(): Promise<Outage[]>` → `GET /outages`
  - `submitReport(input): Promise<Outage>` → `POST /reports`
  - `confirmOutage(id): Promise<Outage>` → `POST /outages/{id}/confirmations`
- First implementation: `localReportService.ts`. It treats the mock outages as official data and saves only the user's own reports and confirmations to `localStorage`, so they survive a refresh. It adds a fake 300 ms delay.
- `useOutages` loads outages through `listOutages()` and exposes `isLoading` / `error`.
- Keep the methods async so an HTTP implementation can replace it later (see Step 10).
- **Done when:** the service can be called from the hook and returns the created or updated outage.

### Step 4: Add a "Report a Power Cut" entry point (FR-010)

- Add a floating button over the map, e.g. `frontend/src/reporting/ReportButton.tsx`.
- Clicking it enters **report mode**: the map cursor changes, and a small panel tells the user "Tap the map where the power is out, or use your location".
- Add a cancel action to leave report mode (Cancel button or Escape).
- Implementation: `useReportFlow` holds the flow state as a union type (`idle` | `choosingLocation`, extended in later steps). `ReportPanel` replaces the button while reporting. `ReportModeLayer` (inside `<MapContainer>`) switches the cursor by toggling a class on Leaflet's container, because `MapContainer` ignores `className` changes after mount.
- **Done when:** the user can enter and leave report mode.

### Step 5: Choose a location (FR-011)

- **Map pick:** in report mode, use react-leaflet's `useMapEvents({ click })` to capture the clicked point and show a draggable "pending report" marker.
- **Device location:** a "Use My Location" button calls `navigator.geolocation.getCurrentPosition`. Handle:
  - permission denied → explain and fall back to map pick
  - timeout or unavailable → same fallback
  - success → centre the map there and place the pending marker
- Implementation notes:
  - The flow state's `choosingLocation` step holds `location: PendingLocation | null` (`lat`, `lng`, `method`, optional `accuracyM`).
  - Device locations show an accuracy circle. Dragging the pin turns the location into a map pick and drops the accuracy radius.
  - The pin is a CSS `divIcon`, because Leaflet's default marker image doesn't load under Vite without extra setup.
  - `OutageMap` takes `children`, so App can put report layers inside the map without the map knowing about reporting.
  - A slow device-location result that arrives after Cancel is ignored.
  - Geolocation only works on HTTPS or localhost, so the deployed app must use HTTPS.
- **Done when:** both methods produce a pending location the user can adjust before submitting.

### Step 6: Check for nearby existing outages (FR-013)

- Add `frontend/src/lib/geo.ts` with a `distanceMeters(a, b)` (haversine) helper.
- When a pending location is set, look for **ongoing** outages within a configurable radius (e.g. `NEARBY_RADIUS_M = 1000`).
- If any are found, show them first: "Is It This Outage?" with a **"Yes, I'm Affected Too"** button (calls `confirmOutage`) and a **"No, Report a New One"** button.
- Implementation notes:
  - A **Continue** button on the location step runs the check (`findNearbyOutages`). The radius and the maximum number of candidates (3) live in `reporting/config.ts`.
  - The flow now goes `choosingLocation → nearbyOutages → done` when confirming, or `→ details` for a new report. `details` is a placeholder until Step 7.
  - Back returns to the location step and keeps the pin. After Continue, the pin is locked.
  - The map zooms to fit the pin and the candidate outages.
  - The panel is split into one component per step under `reporting/steps/`.
  - If the user closes the panel while a confirmation is in flight, the map still updates, because the confirmation was recorded.
- **Backend:** the nearby lookup should become a PostGIS query (`ST_DWithin` on a geography column). Whether it's a separate `GET /outages/nearby` call or part of `POST /reports` is an API design decision.
- **Done when:** reporting near an existing ongoing outage offers a confirmation instead of creating a duplicate straight away.

### Step 7: Report form and validation (FR-012)

- Add `frontend/src/reporting/ReportForm.tsx` with a location summary, an optional note, and Submit / Cancel buttons.
- Add `frontend/src/reporting/validateReport.ts`, a pure function that returns field errors:
  - lat in [-90, 90], lng in [-180, 180], both finite numbers
  - note trimmed and at most ~280 characters
  - location is required
- Disable Submit while it's invalid or already submitting, and show inline errors.
- **Done when:** invalid input can't be submitted, and valid input creates a community outage that appears on the map right away.

### Step 8: Limit duplicate submissions (FR-014)

- Client side (first version): store recent submissions in `localStorage` (`{ lat, lng, at }`).
- Block a new report, or a confirmation of the same outage, if the same browser submitted within `REPORT_COOLDOWN_MS` (e.g. 30 min) and within the nearby radius. Show a friendly message saying when they can report again.
- Put the config values in one place, e.g. `frontend/src/reporting/config.ts`.
- Note: this is easy to get around. Real enforcement needs to happen on the server (Step 10).
- **Done when:** a second report from the same spot within the cooldown is refused with a clear message.

### Step 9: Show community reports differently (FR-005 / FR-017)

- In `OutageMarker.tsx`, style community outages differently from official ones (e.g. dashed outline or a different shape), and add "Community Report · N People Affected" to the popup.
- Add a small map legend explaining the colours and styles.
- **Done when:** users can tell official and community outages apart at a glance and in the popup.

### Step 10: Real backend (later phase)

- Backend lives in `backend/` in this repo: FastAPI + PostgreSQL/PostGIS (architecture decided separately).
- Endpoints: `POST /reports`, `POST /outages/:id/confirmations`, `GET /outages?bbox=…`.
- Do validation and rate-limiting on the server (by IP or device token, or by user once accounts exist, FR-019).
- Replace the `reportService.ts` implementation with HTTP calls. The UI shouldn't need to change.
- This step also leads into incident grouping (FR-015 / FR-016).

### Step 11: Testing

- Add Vitest (+ React Testing Library) to the project. There is currently no test setup.
- Unit tests: `validateReport`, `distanceMeters`, nearby-outage lookup, cooldown logic.
- Component tests: report mode flow, the confirm-existing-outage path, and the geolocation-denied fallback (mock `navigator.geolocation`).
- Manual check: report on desktop and mobile widths, and run `npm run lint` and `npm run build` in `frontend/`.

### Step 12: Update requirements

- Tick FR-010 to FR-014 in `OutageWatch_FR.md` as each one is delivered.

---

## Open decisions

| Decision | Options | Suggested default |
|---|---|---|
| Anonymous reporting? | Anonymous / sign-in required | Anonymous for v1, with a cooldown |
| Nearby radius | 500 m – 2 km | 1 km |
| Cooldown period | 15 min – 2 h | 30 min |
| Free-text note | Allow / don't allow | Allow, 280 chars, show as plain text only |
| When a community report expires | Fixed TTL / no confirmations for X hours | Decide alongside FR-025 |
| Backend design | FastAPI + Postgres/PostGIS (decided); details TBD | Design after Steps 1–9 |

## Out of scope for this spec

- Grouping reports into incidents (FR-015 / FR-016)
- Accounts and notifications (FR-019 – FR-021)
- Official data ingestion (FR-022 – FR-024)
