export type DeviceLocation = {
  lat: number
  lng: number
  /** Radius in metres the browser is ~95% confident the user is within. */
  accuracyM: number
}

/** An error with a message that's safe to show the user. */
export class DeviceLocationError extends Error {}

const OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 10_000,
  // Accept a cached position up to a minute old.
  maximumAge: 60_000,
}

/**
 * Asks the browser for the device's location.
 *
 * Note: browsers only allow this on secure origins (HTTPS or localhost), so
 * the deployed app must be served over HTTPS.
 */
export function getDeviceLocation(): Promise<DeviceLocation> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new DeviceLocationError("Your browser can't share your location."))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracyM: position.coords.accuracy,
        }),
      (error) => reject(new DeviceLocationError(messageFor(error))),
      OPTIONS,
    )
  })
}

function messageFor(error: GeolocationPositionError): string {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return 'Location permission was denied.'
    case error.TIMEOUT:
      return 'Finding your location took too long.'
    default:
      return "Your location isn't available right now."
  }
}
