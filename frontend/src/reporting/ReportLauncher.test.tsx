import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ReportLauncher } from './ReportLauncher'

function setup() {
  const onStart = vi.fn()
  const user = userEvent.setup()
  render(
    <>
      <p>Outside</p>
      <ReportLauncher onStart={onStart} />
    </>,
  )
  const bolt = screen.getByRole('button', { name: 'Report a Power Cut' })
  return { onStart, user, bolt }
}

describe('ReportLauncher', () => {
  it('opens the drop-up with both location options', async () => {
    const { user, bolt } = setup()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()

    await user.click(bolt)

    expect(bolt).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('menuitem', { name: 'Use Current Location' })).toHaveFocus()
    expect(screen.getByRole('menuitem', { name: 'Select Location' })).toBeInTheDocument()
  })

  it.each([
    ['Use Current Location', 'device'],
    ['Select Location', 'map'],
  ])('"%s" starts reporting in %s mode and closes the menu', async (label, mode) => {
    const { user, bolt, onStart } = setup()
    await user.click(bolt)
    await user.click(screen.getByRole('menuitem', { name: label }))
    expect(onStart).toHaveBeenCalledWith(mode)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('closes on Escape, outside click, or clicking the bolt again', async () => {
    const { user, bolt, onStart } = setup()

    await user.click(bolt)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()

    await user.click(bolt)
    await user.click(screen.getByText('Outside'))
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()

    await user.click(bolt)
    await user.click(bolt)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()

    expect(onStart).not.toHaveBeenCalled()
  })
})
