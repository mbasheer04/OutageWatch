import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { MAX_NOTE_LENGTH } from '../config'
import { ReportDetailsStep } from './ReportDetailsStep'

function setup(props: Partial<Parameters<typeof ReportDetailsStep>[0]> = {}) {
  const onSubmit = vi.fn()
  const onBack = vi.fn()
  render(
    <ReportDetailsStep
      location={{ lat: 51.5, lng: -0.1, method: 'map' }}
      submitting={false}
      error={null}
      onSubmit={onSubmit}
      onBack={onBack}
      {...props}
    />,
  )
  return { onSubmit, onBack, user: userEvent.setup() }
}

const submitButton = () => screen.getByRole('button', { name: 'Submit Report' })
const noteBox = () => screen.getByLabelText(/Note/)

describe('ReportDetailsStep', () => {
  it('submits with no note', async () => {
    const { user, onSubmit } = setup()
    await user.click(submitButton())
    expect(onSubmit).toHaveBeenCalledWith('')
  })

  it('submits the typed note and counts down characters', async () => {
    const { user, onSubmit } = setup()
    await user.type(noteBox(), 'Lights out')
    expect(screen.getByText(`${MAX_NOTE_LENGTH - 10} characters left`)).toBeInTheDocument()
    await user.click(submitButton())
    expect(onSubmit).toHaveBeenCalledWith('Lights out')
  })

  it('blocks a note that is too long', async () => {
    const { user, onSubmit } = setup()
    await user.click(noteBox())
    await user.paste('a'.repeat(MAX_NOTE_LENGTH + 1))
    expect(noteBox()).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText(/or fewer/)).toBeInTheDocument()
    expect(submitButton()).toBeDisabled()
    await user.click(submitButton())
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('locks the form while sending', () => {
    setup({ submitting: true })
    expect(screen.getByRole('button', { name: 'Sending…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled()
    expect(noteBox()).toBeDisabled()
  })

  it('shows a submit error from the server', () => {
    setup({ error: 'Server down' })
    expect(screen.getByRole('alert')).toHaveTextContent('Server down')
  })

  it('labels a device location as the current location', () => {
    setup({ location: { lat: 51.5, lng: -0.1, method: 'device', accuracyM: 12.4 } })
    expect(screen.getByText('Your Current Location')).toBeInTheDocument()
    expect(screen.getByText(/±12 m/)).toBeInTheDocument()
  })
})
