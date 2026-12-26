import { describe, expect, it } from 'vitest'
import { ongoing, restored } from '../test/fixtures'
import { displayStatusOf, POSSIBLY_ONGOING_AFTER_MS } from './displayStatus'

const lastUpdatedAt = '2026-12-01T10:00:00.000Z'
const dayLater = Date.parse(lastUpdatedAt) + POSSIBLY_ONGOING_AFTER_MS

describe('displayStatusOf', () => {
  it('is only possibly ongoing 24 hours after the last community report', () => {
    const outage = ongoing({ source: 'community', lastUpdatedAt })
    expect(displayStatusOf(outage, dayLater - 1)).toBe('ongoing')
    expect(displayStatusOf(outage, dayLater)).toBe('possiblyOngoing')
  })

  it('counts from the last report, not from when the outage started', () => {
    const outage = ongoing({
      source: 'community',
      startedAt: '2026-11-28T10:00:00.000Z',
      lastUpdatedAt,
    })
    expect(displayStatusOf(outage, dayLater - 1)).toBe('ongoing')
  })

  it('leaves official and restored outages alone', () => {
    expect(displayStatusOf(ongoing({ source: 'official', lastUpdatedAt }), dayLater)).toBe(
      'ongoing',
    )
    expect(displayStatusOf(restored({ source: 'community', lastUpdatedAt }), dayLater)).toBe(
      'restored',
    )
  })
})
