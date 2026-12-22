type LoadErrorBannerProps = {
  message: string
  isRetrying: boolean
  onRetry: () => void
}

/** Shown over the map when outages can't be loaded. */
export function LoadErrorBanner({ message, isRetrying, onRetry }: LoadErrorBannerProps) {
  return (
    <div className="load-error" role="alert">
      <span>{message}</span>
      <button type="button" className="load-error__retry" onClick={onRetry} disabled={isRetrying}>
        {isRetrying ? 'Retrying…' : 'Try Again'}
      </button>
    </div>
  )
}
