// @vitest-environment jsdom

import { ThemeProvider, createTheme } from '@mui/material/styles'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useSnackbar } from 'notistack'
import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NotificationSnackbarProvider } from '@/components/NotificationSnackbarProvider'

const Notifier = () => {
  const { enqueueSnackbar } = useSnackbar()
  return (
    <>
      <button
        type="button"
        onClick={() => enqueueSnackbar('PDF generated successfully')}
      >
        Notify
      </button>
      <button type="button" onClick={vi.fn()}>
        Download PDF
      </button>
    </>
  )
}

afterEach(() => {
  cleanup()
})

describe('notification placement (defect 5)', () => {
  it('anchors toasts bottom-right so the top-right header action stays clear', async () => {
    const user = userEvent.setup()
    render(
      <ThemeProvider theme={createTheme()}>
        <NotificationSnackbarProvider>
          <Notifier />
        </NotificationSnackbarProvider>
      </ThemeProvider>
    )

    await user.click(screen.getByRole('button', { name: /notify/i }))
    expect(
      await screen.findByText('PDF generated successfully')
    ).toBeInTheDocument()

    const container = document.querySelector('.SnackbarContainer-root')
    expect(container).not.toBeNull()
    expect(container).toHaveClass('SnackbarContainer-bottom')
    expect(container).toHaveClass('SnackbarContainer-right')
    expect(container).not.toHaveClass('SnackbarContainer-top')
    expect(container).toHaveClass('SnackbarContainer-root')
  })
})
