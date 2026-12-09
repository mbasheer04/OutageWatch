import { LocateFixed, MapPin, Zap } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ReportLocationMethod } from '../outages/types'
import './reporting.css'

type ReportLauncherProps = {
  /** Starts reporting with the chosen way of picking the location. */
  onStart: (method: ReportLocationMethod) => void
}

/**
 * Floating lightning-bolt button. Opens a drop-up menu with the two ways
 * to choose where the power cut is.
 */
export function ReportLauncher({ onStart }: ReportLauncherProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const firstItemRef = useRef<HTMLButtonElement>(null)

  // While open: close on Escape or on a click anywhere outside the launcher.
  useEffect(() => {
    if (!open) return

    function handlePointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    firstItemRef.current?.focus()
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  function choose(method: ReportLocationMethod) {
    setOpen(false)
    onStart(method)
  }

  return (
    <div className="report-launcher" ref={rootRef}>
      {open && (
        <div className="report-menu" role="menu" aria-label="Report a Power Cut">
          <button
            ref={firstItemRef}
            type="button"
            role="menuitem"
            className="report-menu__item"
            onClick={() => choose('device')}
          >
            <LocateFixed className="report-menu__icon" aria-hidden />
            Use Current Location
          </button>
          <button
            type="button"
            role="menuitem"
            className="report-menu__item"
            onClick={() => choose('map')}
          >
            <MapPin className="report-menu__icon" aria-hidden />
            Select Location
          </button>
        </div>
      )}
      <button
        type="button"
        className="report-fab"
        aria-label="Report a Power Cut"
        title="Report a Power Cut"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <Zap className="report-fab__icon" fill="currentColor" aria-hidden />
      </button>
    </div>
  )
}
