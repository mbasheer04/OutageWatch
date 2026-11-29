# OutageWatch: Functional Requirements

> **Working draft.** These are proposed requirements, not a final specification.

## 1. Outage discovery and map

- [ ] **FR-001:** The system shall display known power outages on an interactive map.
- [x] **FR-002:** The user shall be able to pan and zoom the map.
- [x] **FR-003:** The user shall be able to view nearby outages.
- [x] **FR-004:** The user shall be able to select an outage to view its details.
- [ ] **FR-005:** The system shall distinguish official utility outage data from community-submitted reports.

## 2. Outage details and status

- [ ] **FR-006:** The system shall display available outage details, including status, affected area, start time, and estimated restoration time when provided by the source.
- [ ] **FR-007:** The system shall show when outage information was last updated.
- [ ] **FR-008:** The system shall indicate when an estimated restoration time or other detail is unavailable.
- [ ] **FR-009:** The system shall update outage information when new data is received from the official source.

## 3. Community reports

- [ ] **FR-010:** A user shall be able to report that they are experiencing a power outage.
- [ ] **FR-011:** A user shall be able to provide a report location, using a selected map location or device location if permission is granted.
- [ ] **FR-012:** The system shall validate report submissions and reject invalid or incomplete data.
- [ ] **FR-013:** The system shall let users confirm that they are affected by an existing outage rather than creating a duplicate report.
- [ ] **FR-014:** The system shall prevent or limit duplicate submissions from the same user or source within a configurable period.

## 4. Incident grouping and confidence

- [ ] **FR-015:** The system shall group nearby reports submitted within a configurable time window into a potential outage incident.
- [ ] **FR-016:** The system shall update an incident as additional reports or official data arrive.
- [ ] **FR-017:** The system shall communicate whether an incident is based on official data, community reports, or both.
- [ ] **FR-018:** The system shall not present a community-derived confidence estimate as an official utility assessment.

## 5. Accounts and notifications (optional / later phase)

- [ ] **FR-019:** A user shall be able to create an account and sign in.
- [ ] **FR-020:** A user shall be able to subscribe to outage alerts for a selected location.
- [ ] **FR-021:** The system shall notify subscribed users when an outage's status changes, subject to their notification preferences.

## 6. Administration and data management

- [ ] **FR-022:** The system shall periodically retrieve data from the configured official outage data source.
- [ ] **FR-023:** The system shall normalise incoming records into a consistent internal format.
- [ ] **FR-024:** The system shall handle source outages, malformed records, and failed data retrieval without corrupting stored records.
- [ ] **FR-025:** The system shall mark or remove stale and resolved incidents according to defined rules.

## 7. Scope decisions to make

- **Initial geographic coverage:** e.g. UK Power Networks' coverage area only.
- **Supported client:** e.g. responsive web app first; Android client later.
- **Reporting without an account:** decide whether reports can be submitted anonymously or require sign-in.
- **Resolved/stale outage rules:** define when an outage is considered resolved or no longer current.
- **Out of scope for the first release:** list features intentionally postponed.

---

**Important:** Verify the source API's actual fields, update frequency, geographic coverage, terms, and limitations before relying on it. The requirements above describe a possible product; they do not guarantee that the official data source provides every field or capability.
