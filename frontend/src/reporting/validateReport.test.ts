import { describe, expect, it } from 'vitest'
import { MAX_NOTE_LENGTH } from './config'
import { hasErrors, normaliseNote, validateReport } from './validateReport'

const valid = { lat: 51.5, lng: -0.1, locationMethod: 'map' as const }

describe('validateReport', () => {
  it('accepts a valid report with or without a note', () => {
    expect(validateReport(valid)).toEqual({})
    expect(validateReport({ ...valid, note: 'Whole street is out' })).toEqual({})
  })

  it('requires a location', () => {
    expect(validateReport({ note: 'hi' }).location).toBeDefined()
    expect(validateReport({ lat: 51.5 }).location).toBeDefined()
  })

  it.each([
    ['latitude above 90', { lat: 91, lng: 0 }],
    ['latitude below -90', { lat: -91, lng: 0 }],
    ['longitude above 180', { lat: 0, lng: 181 }],
    ['longitude below -180', { lat: 0, lng: -181 }],
    ['NaN', { lat: Number.NaN, lng: 0 }],
    ['Infinity', { lat: 0, lng: Number.POSITIVE_INFINITY }],
  ])('rejects %s', (_label, location) => {
    expect(validateReport(location).location).toBeDefined()
  })

  it('accepts the exact boundaries', () => {
    expect(validateReport({ lat: 90, lng: 180 })).toEqual({})
    expect(validateReport({ lat: -90, lng: -180 })).toEqual({})
  })

  it('limits the note length, ignoring surrounding whitespace', () => {
    const atLimit = 'a'.repeat(MAX_NOTE_LENGTH)
    expect(validateReport({ ...valid, note: atLimit })).toEqual({})
    expect(validateReport({ ...valid, note: `  ${atLimit}  ` })).toEqual({})
    expect(validateReport({ ...valid, note: `${atLimit}a` }).note).toBeDefined()
  })
})

describe('hasErrors', () => {
  it('is true only when there are errors', () => {
    expect(hasErrors({})).toBe(false)
    expect(hasErrors({ note: 'Too long' })).toBe(true)
  })
})

describe('normaliseNote', () => {
  it('trims the note and drops it when blank', () => {
    expect(normaliseNote('  Lights out  ')).toBe('Lights out')
    expect(normaliseNote('   ')).toBeUndefined()
    expect(normaliseNote('')).toBeUndefined()
  })
})
