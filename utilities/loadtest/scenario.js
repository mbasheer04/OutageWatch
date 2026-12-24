// Simulated users for k6. Started by run.py, which sets the environment variables.
//
// Each step sends a fixed number of user actions per second, whether or not the
// server keeps up. Real users don't slow down just because the server has.

import http from 'k6/http'
import { randomSeed } from 'k6'
import { Trend } from 'k6/metrics'

const BASE_URL = 'http://api:8000'
const RATES = __ENV.RATES.split(',').map(Number)
const STEP_S = Number(__ENV.STEP_SECONDS)
/** Share of actions that report or confirm an outage; the rest move the map. */
const WRITE_SHARE = Number(__ENV.WRITE_SHARE)

const WARMUP_S = 10
/** Pause between steps, so one step's leftovers don't slow down the next. */
const GAP_S = 5
const MAX_P95_MS = 200
/** Far beyond passing: stop the test here instead of hammering a stuck server. */
const GIVE_UP_P95_MS = 1000

const stepName = (rate) => `rate_${rate}`

const cities = JSON.parse(open('./cities.json'))
const totalWeight = cities.reduce((sum, city) => sum + city.weight, 0)

const responseKb = new Trend('response_kb')

function buildOptions() {
  const step = (rate, startS, durationS) => ({
    executor: 'constant-arrival-rate',
    rate,
    timeUnit: '1s',
    startTime: `${startS}s`,
    duration: `${durationS}s`,
    gracefulStop: `${GAP_S}s`,
    preAllocatedVUs: Math.max(20, rate),
    maxVUs: Math.max(50, rate * 2),
  })

  const scenarios = { warmup: step(2, 0, WARMUP_S) }
  const thresholds = {}
  RATES.forEach((rate, i) => {
    const name = stepName(rate)
    scenarios[name] = step(rate, WARMUP_S + GAP_S + i * (STEP_S + GAP_S), STEP_S)

    // k6 only reports a metric per step if it has a threshold. The ones that
    // always hold are there for that reason.
    const giveUp = {
      threshold: `p(95)<${GIVE_UP_P95_MS}`,
      abortOnFail: true,
      delayAbortEval: '10s',
    }
    thresholds[`http_req_duration{scenario:${name},kind:read}`] = [`p(95)<${MAX_P95_MS}`, giveUp]
    thresholds[`http_req_duration{scenario:${name},kind:write}`] = [`p(95)<${MAX_P95_MS}`]
    thresholds[`http_req_failed{scenario:${name}}`] = ['rate<0.01']
    thresholds[`http_reqs{scenario:${name}}`] = ['count>=0']
    thresholds[`iterations{scenario:${name}}`] = ['count>=0']
    thresholds[`dropped_iterations{scenario:${name}}`] = ['count>=0']
    thresholds[`response_kb{scenario:${name}}`] = ['avg>=0']
  })

  return {
    scenarios,
    thresholds,
    summaryTrendStats: ['avg', 'med', 'p(95)', 'p(99)', 'max'],
    // Don't keep map responses in memory: only their size and timing matter.
    discardResponseBodies: true,
  }
}

export const options = buildOptions()

// Give each simulated user their own repeatable sequence of random choices.
randomSeed(1000 + __VU)

// ---------- What the frontend asks for ----------

const SCREEN = { width: 1440, height: 800 }
/** Screen plus LOAD_MARGIN (0.75) on every side, as in frontend/src/map/loadArea.ts. */
const LOADED_SCREENS = 2.5
const KM_PER_DEGREE = 111.2

function random(min, max) {
  return min + Math.random() * (max - min)
}

/** A normally distributed random number (Box-Muller). */
function gaussian(spread) {
  return spread * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random())
}

function pickCity() {
  let left = Math.random() * totalWeight
  return cities.find((city) => (left -= city.weight) < 0) ?? cities[0]
}

function pointIn(city) {
  return {
    lat: city.lat + gaussian(city.spreadKm) / KM_PER_DEGREE,
    lng: city.lng + gaussian(city.spreadKm) / (KM_PER_DEGREE * Math.cos((city.lat * Math.PI) / 180)),
  }
}

/** Width and height of the screen in degrees. */
function screenSize({ lat, zoom }) {
  const degreesPerPixel = 360 / (256 * 2 ** zoom)
  return {
    lng: SCREEN.width * degreesPerPixel,
    lat: SCREEN.height * degreesPerPixel * Math.cos((lat * Math.PI) / 180),
  }
}

function boxAround({ lat, lng }, height, width) {
  return [lng - width / 2, lat - height / 2, lng + width / 2, lat + height / 2].join(',')
}

function getOutages(bbox, user, extra = {}) {
  const response = http.get(`${BASE_URL}/outages?bbox=${bbox}`, {
    headers: { 'X-Forwarded-For': user.ip },
    // One name for every area, or k6 would track each URL separately.
    tags: { kind: 'read', name: 'GET /outages' },
    timeout: '5s',
    ...extra,
  })
  return response
}

function loadMap(user) {
  const size = screenSize(user.view)
  const bbox = boxAround(user.view, size.lat * LOADED_SCREENS, size.lng * LOADED_SCREENS)
  const response = getOutages(bbox, user)
  const bytes = Number(response.headers['Content-Length'])
  if (response.status === 200 && bytes > 0) {
    responseKb.add(bytes / 1024)
  }
}

function post(path, name, body, user) {
  http.post(`${BASE_URL}${path}`, JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': user.ip },
    tags: { kind: 'write', name },
    timeout: '5s',
  })
}

// ---------- What users do ----------

/** A visit: open the app on London, go to a city, look around, then leave. */
function newUser() {
  const octet = () => Math.floor(random(1, 255))
  return {
    ip: `${octet()}.${octet()}.${octet()}.${octet()}`,
    city: pickCity(),
    movesLeft: Math.floor(random(4, 12)),
    // Everyone starts on the app's default view (frontend/src/map/camera.ts).
    view: { lat: 51.5074, lng: -0.1278, zoom: 11 },
    atStart: true,
  }
}

function moveMap(user) {
  if (user.atStart) {
    user.atStart = false
    user.view = { ...pointIn(user.city), zoom: Math.floor(random(11, 15)) }
    return
  }
  // Pan half a screen to a screen. Shorter pans don't make a request.
  const size = screenSize(user.view)
  const distance = random(0.5, 1) * (Math.random() < 0.5 ? -1 : 1)
  if (Math.random() < 0.5) {
    user.view.lng += size.lng * distance
  } else {
    user.view.lat += size.lat * distance
  }
}

/** Reports a new outage, after the "is it this outage?" check. */
function reportOutage(user) {
  const here = pointIn(user.city)
  getOutages(boxAround(here, 0.00045, 0.0007), user) // About 25 m each way.
  post('/reports', 'POST /reports', { ...here, locationMethod: 'map', note: 'Load test' }, user)
}

/** Confirms an ongoing outage somewhere in the user's city. */
function confirmOutage(user) {
  const response = getOutages(boxAround(pointIn(user.city), 0.04, 0.06), user, {
    responseType: 'text',
  })
  const ongoing =
    response.status === 200 ? response.json().filter((o) => o.status === 'ongoing') : []
  if (ongoing.length === 0) {
    return
  }
  const { id, lat, lng } = ongoing[Math.floor(Math.random() * ongoing.length)]
  const path = `/outages/${id}/confirmations`
  const name = 'POST /outages/{id}/confirmations'
  post(path, name, { lat, lng, locationMethod: 'device' }, user)
}

let user = null

export function setup() {
  // Lets run.py line up CPU readings with steps.
  return { startedAt: Date.now() }
}

export default function () {
  if (user == null || user.movesLeft === 0) {
    user = newUser()
    loadMap(user)
    return
  }
  user.movesLeft -= 1
  if (Math.random() >= WRITE_SHARE) {
    moveMap(user)
    loadMap(user)
  } else if (Math.random() < 0.5) {
    reportOutage(user)
  } else {
    confirmOutage(user)
  }
}

export function handleSummary(data) {
  return { '/loadtest/results/.raw.json': JSON.stringify(data) }
}
