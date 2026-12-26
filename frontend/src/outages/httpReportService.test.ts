import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ongoing } from '../test/fixtures'
import { httpReportService as service } from './httpReportService'

const area = { minLng: -0.2, minLat: 51.4, maxLng: 0.1, maxLat: 51.6 }
const here = {
  id: '7f0c2f0e-52a5-4b7e-9f0b-0d6d3c1f8a11',
  lat: 51.5,
  lng: -0.1,
  locationMethod: 'map',
} as const

const fetchMock = vi.fn<typeof fetch>()

function respond(status: number, body: unknown) {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }))
}

/** The URL and options of the only request made. */
function sentRequest() {
  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [url, init] = fetchMock.mock.calls[0]
  return { url: new URL(String(url)), init }
}

describe('httpReportService', () => {
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('lists outages in an area', async () => {
    const outages = [ongoing()]
    respond(200, outages)
    expect(await service.listOutages(area)).toEqual(outages)
    const { url } = sentRequest()
    expect(url.pathname).toBe('/outages')
    expect(url.searchParams.get('bbox')).toBe('-0.2,51.4,0.1,51.6')
  })

  it('posts a new report', async () => {
    const created = ongoing({ id: 'new' })
    respond(201, created)
    expect(await service.submitReport({ ...here, note: 'Dark street' })).toEqual(created)
    const { url, init } = sentRequest()
    expect(url.pathname).toBe('/reports')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({ ...here, note: 'Dark street' })
  })

  it('posts a confirmation to the outage', async () => {
    respond(201, ongoing({ id: 'abc' }))
    await service.confirmOutage('abc', here)
    const { url, init } = sentRequest()
    expect(url.pathname).toBe('/outages/abc/confirmations')
    expect(JSON.parse(String(init?.body))).toEqual(here)
  })

  it("shows the API's own message when it refuses a request", async () => {
    respond(409, { detail: 'This outage has already been restored' })
    await expect(service.confirmOutage('abc', here)).rejects.toThrow(
      'This outage has already been restored',
    )
  })

  it('hides validation details meant for developers', async () => {
    respond(422, { detail: [{ loc: ['body', 'lat'], msg: 'Input should be a number' }] })
    await expect(service.submitReport(here)).rejects.toThrow("That request wasn't valid")
  })

  it('hides server error details', async () => {
    respond(500, { detail: 'secret stack trace' })
    await expect(service.listOutages(area)).rejects.toThrow('Something went wrong on our side')
  })

  it('explains when the server is unreachable', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(service.listOutages(area)).rejects.toThrow("Couldn't reach OutageWatch")
  })
})
