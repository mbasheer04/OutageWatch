import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ongoing } from '../test/fixtures'
import { reportService } from './reportService'
import type { Outage } from './types'
import { useOutages } from './useOutages'

vi.mock('./reportService', () => ({
  reportService: { listOutages: vi.fn(), submitReport: vi.fn(), confirmOutage: vi.fn() },
}))

const service = vi.mocked(reportService)

const areaA = { minLng: 0, minLat: 0, maxLng: 1, maxLat: 1 }
const areaB = { minLng: 5, minLat: 5, maxLng: 6, maxLat: 6 }

describe('useOutages', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('waits until the visible area is known', () => {
    renderHook(() => useOutages(null))
    expect(service.listOutages).not.toHaveBeenCalled()
  })

  it('ignores a slow response for an area the user has left', async () => {
    let respondA: (outages: Outage[]) => void = () => {}
    service.listOutages.mockReturnValueOnce(new Promise((resolve) => (respondA = resolve)))
    service.listOutages.mockResolvedValueOnce([ongoing({ id: 'b' })])

    const { result, rerender } = renderHook(({ area }) => useOutages(area), {
      initialProps: { area: areaA },
    })
    rerender({ area: areaB })
    await waitFor(() => expect(result.current.outages.map((o) => o.id)).toEqual(['b']))

    await act(async () => respondA([ongoing({ id: 'a' })]))
    expect(result.current.outages.map((o) => o.id)).toEqual(['b'])
  })

  it('keeps the current outages when a reload fails', async () => {
    service.listOutages.mockResolvedValueOnce([ongoing({ id: 'a' })])
    const { result } = renderHook(() => useOutages(areaA))
    await waitFor(() => expect(result.current.outages).toHaveLength(1))

    service.listOutages.mockRejectedValueOnce(new Error('Server down'))
    act(() => result.current.reload())
    await waitFor(() => expect(result.current.error).toBe('Server down'))
    expect(result.current.outages).toHaveLength(1)
  })

  it('shows a saved outage once and reloads', async () => {
    service.listOutages.mockResolvedValue([ongoing({ id: 'a', reportCount: 2 })])
    const { result } = renderHook(() => useOutages(areaA))
    await waitFor(() => expect(result.current.outages).toHaveLength(1))

    act(() => result.current.saveOutage(ongoing({ id: 'a', reportCount: 2 })))
    expect(result.current.outages).toHaveLength(1)
    await waitFor(() => expect(service.listOutages).toHaveBeenCalledTimes(2))
  })
})
