import './reporting.css'

type ReportButtonProps = {
  onClick: () => void
}

export function ReportButton({ onClick }: ReportButtonProps) {
  return (
    <button type="button" className="report-button" onClick={onClick}>
      Report a Power Cut
    </button>
  )
}
