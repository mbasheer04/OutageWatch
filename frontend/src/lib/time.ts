export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString()
}

export function formatOptionalDateTime(iso: string | null): string {
  if (iso == null) {
    return 'Not Available'
  }
  return formatDateTime(iso)
}
