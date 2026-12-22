import { render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ChooseLocationStep } from './ChooseLocationStep'

/** Replaces navigator.geolocation with one that calls back with `result`. */
function mockGeolocation(result: { coords: Partial<GeolocationCoordinates> } | { code: number }) {
  const getCurrentPosition = vi.fn((success: PositionCallback, failure?: PositionErrorCallback) => {
    if ('coords' in result) {
      success(result as GeolocationPosition)
    } else {
      failure?.({ code: result.code, PERMISSION_DENIED: 1, TIMEOUT: 3 } as GeolocationPositionError)
    }
  })
  vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition } })
  return getCurrentPosition
}

function setup(
  mode: 'device' | 'map',
  props: Partial<ComponentProps<typeof ChooseLocationStep>> = {},
) {
  const onLocationChange = vi.fn()
  render(
    <ChooseLocationStep
      mode={mode}
      location={null}
      checking={false}
      error={null}
      onLocationChange={onLocationChange}
      onContinue={vi.fn()}
      onCancel={vi.fn()}
      {...props}
    />,
  )
  return { onLocationChange }
}

describe('ChooseLocationStep', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('asks for the device location once in device mode and passes it on', async () => {
    const getCurrentPosition = mockGeolocation({
      coords: { latitude: 51.5, longitude: -0.1, accuracy: 20 },
    })
    const { onLocationChange } = setup('device')
    await vi.waitFor(() =>
      expect(onLocationChange).toHaveBeenCalledWith({
        lat: 51.5,
        lng: -0.1,
        accuracyM: 20,
        method: 'device',
      }),
    )
    expect(getCurrentPosition).toHaveBeenCalledTimes(1)
  })

  it('falls back to tapping the map when permission is denied', async () => {
    mockGeolocation({ code: 1 })
    const { onLocationChange } = setup('device')
    expect(await screen.findByRole('alert')).toHaveTextContent('Location permission was denied.')
    expect(screen.getByText('Tap the map to choose the spot instead.')).toBeInTheDocument()
    expect(onLocationChange).not.toHaveBeenCalled()
  })

  it('does not ask for the location in map mode', () => {
    const getCurrentPosition = mockGeolocation({ coords: { latitude: 0, longitude: 0, accuracy: 1 } })
    setup('map')
    expect(getCurrentPosition).not.toHaveBeenCalled()
    expect(screen.getByText('Tap the map where the power is out.')).toBeInTheDocument()
  })

  it('disables Continue until there is a location', () => {
    mockGeolocation({ coords: { latitude: 0, longitude: 0, accuracy: 1 } })
    setup('map')
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled()
  })

  it('disables the button while checking for nearby outages', () => {
    setup('map', { location: { lat: 51.5, lng: -0.1, method: 'map' }, checking: true })
    expect(screen.getByRole('button', { name: 'Checking…' })).toBeDisabled()
  })

  it('shows an error from the nearby check and allows another try', () => {
    setup('map', { location: { lat: 51.5, lng: -0.1, method: 'map' }, error: 'Server down' })
    expect(screen.getByRole('alert')).toHaveTextContent('Server down')
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled()
  })
})
