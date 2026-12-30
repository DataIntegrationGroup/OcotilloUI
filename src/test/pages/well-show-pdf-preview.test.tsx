// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WellCompilationSnapshot } from '@/hooks/useWellCompilationData'
import { ReportRail } from '@/pages/ocotillo/thing/components/ReportRail'
import { WellShowPdfPreview } from '@/pages/ocotillo/thing/well-show-pdf-preview'

interface CapturedSheetArgs {
  includeOwnerPage?: boolean
  includeConfidentialContacts?: boolean
  [key: string]: unknown
}

const mockedCapabilities = vi.hoisted(() => vi.fn())
const hookSnapshot = vi.hoisted(
  () => ({ value: null as WellCompilationSnapshot | null })
)
const capturedArgs = vi.hoisted(
  () => ({ value: [] as CapturedSheetArgs[] })
)
const renderMock = vi.hoisted(() => vi.fn())
const locationSearch = vi.hoisted(() => ({ value: '' }))

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.mock('@/settings', () => ({
  settings: {
    ocotillo_api_url: 'http://127.0.0.1:4010',
    urlprefix: '',
    wellntel: { api_key: '' },
  },
}))

vi.mock('@refinedev/core', async () => {
  const actual =
    await vi.importActual<typeof import('@refinedev/core')>('@refinedev/core')
  return {
    ...actual,
    useGo: () => ({ go: vi.fn() }),
    useNotification: () => ({ open: vi.fn() }),
  }
})

vi.mock('@refinedev/mui', () => ({
  Show: ({
    title,
    headerButtons,
    children,
  }: {
    title?: React.ReactNode
    headerButtons?: () => React.ReactNode
    children?: React.ReactNode
  }) => (
    <div>
      {title}
      {headerButtons?.()}
      {children}
    </div>
  ),
}))

vi.mock('@/components', () => ({
  WellShowTitle: () => <div data-testid="well-title" />,
}))

vi.mock('@/components/OcotilloPageHeader', () => ({
  OcotilloHeaderButtons: ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  ),
  ocotilloCardHeaderProps: {},
}))

vi.mock('@/hooks', () => ({
  useAccessCapabilities: () => mockedCapabilities(),
  useWellCompilationData: () => hookSnapshot.value,
}))

vi.mock(
  '@/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument',
  () => ({
    buildFieldSheetHtmlDocument: (args: CapturedSheetArgs) => {
      capturedArgs.value.push(args)
      return '<html><body></body></html>'
    },
    buildFieldSheetHtmlDocuments: () => '<html><body></body></html>',
  })
)

vi.mock('@/components/pdf/forme/renderer', () => ({
  renderHtmlToPdf: (html: string) => renderMock(html),
  downloadPdfBytes: (_pdf: Uint8Array, filename: string) => filename,
  pdfBytesToBlob: () => new Blob(['x'], { type: 'application/pdf' }),
}))

const snapshot = {
  well: { id: 42, name: 'WL-0042' },
  details: undefined,
  rows: [],
  chartSeries: [],
  yearSpan: '',
  contacts: [],
  assets: [],
  sensorDeployments: [],
  sampleMethodsBySampleId: {},
  sampleContactsBySampleId: {},
  fieldStaffContact: undefined,
  qrDataUrl: undefined,
  mapsQrDataUrl: null,
  isLoading: false,
  progress: 100,
} as unknown as WellCompilationSnapshot

const loadedSnapshot = { ...snapshot }

const missingWellSnapshot = {
  ...loadedSnapshot,
  well: undefined,
}

const permissionsLoaded = {
  isLoading: false,
  canViewConfidential: true,
  canEditAmp: true,
  canViewAmp: true,
}

const LocationProbe = () => {
  const location = useLocation()
  locationSearch.value = location.search
  return null
}

const previewElement = (entry = '/ocotillo/well/pdf-preview/42') => (
  <MemoryRouter initialEntries={[entry]}>
      <LocationProbe />
      <Routes>
        <Route
          path="/ocotillo/well/pdf-preview/:id"
          element={<WellShowPdfPreview />}
        />
      </Routes>
    </MemoryRouter>
)

const renderPreview = (entry?: string) => render(previewElement(entry))

beforeEach(() => {
  capturedArgs.value = []
  renderMock.mockReset()
  renderMock.mockImplementation(async () => ({
    pdf: new Uint8Array([37, 80, 68, 70]),
    warnings: [],
  }))
  hookSnapshot.value = loadedSnapshot
  mockedCapabilities.mockReturnValue(permissionsLoaded)
  locationSearch.value = ''
})

afterEach(() => {
  cleanup()
})

describe('preview terminal error states (F3)', () => {
  it('shows an error with Retry when the well could not be loaded', async () => {
    hookSnapshot.value = missingWellSnapshot
    renderPreview('/ocotillo/well/pdf-preview/99999')

    expect(
      await screen.findByText('This well could not be loaded.')
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /retry/i })).toBeEnabled()
    expect(
      screen.getByRole('button', { name: /download pdf/i })
    ).toBeDisabled()

    hookSnapshot.value = loadedSnapshot
    await userEvent.click(screen.getByRole('button', { name: /retry/i }))
    await waitFor(() =>
      expect(
        screen.queryByText('This well could not be loaded.')
      ).not.toBeInTheDocument()
    )
    await waitFor(() =>
      expect(capturedArgs.value).toHaveLength(1)
    )
  })

  it('shows an error when the render throws, with no unhandled rejection', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderMock.mockRejectedValueOnce(new Error('WASM chunk load failed'))
    renderPreview()

    expect(await screen.findByText('The PDF could not be generated.')).toBeInTheDocument()
    await waitFor(() => expect(consoleError).toHaveBeenCalled())
    expect(
      screen.getByRole('button', { name: /download pdf/i })
    ).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: /retry/i }))
    await waitFor(() => expect(capturedArgs.value).toHaveLength(2))
    consoleError.mockRestore()
  })
})

describe('owner-page URL toggle (F4)', () => {
  it('round-trips the owner param through the URL on toggle', async () => {
    renderPreview('/ocotillo/well/pdf-preview/42')
    await waitFor(() => expect(capturedArgs.value).toHaveLength(1))
    expect(locationSearch.value).toBe('')

    const user = userEvent.setup()
    await user.click(screen.getByLabelText('Toggle owner sheet'))
    await waitFor(() => expect(capturedArgs.value).toHaveLength(2))
    expect(locationSearch.value).toBe('?owner=off')
    expect(capturedArgs.value[1].includeOwnerPage).toBe(false)

    await user.click(screen.getByLabelText('Toggle owner sheet'))
    await waitFor(() => expect(capturedArgs.value).toHaveLength(3))
    expect(locationSearch.value).toBe('')
    expect(capturedArgs.value[2].includeOwnerPage).toBe(true)
  })

  it('honors a copied ?owner=off link on load', async () => {
    renderPreview('/ocotillo/well/pdf-preview/42?owner=off')
    await waitFor(() => expect(capturedArgs.value).toHaveLength(1))
    expect(capturedArgs.value[0].includeOwnerPage).toBe(false)
    expect(locationSearch.value).toBe('?owner=off')
  })
})

describe('render gated on permissions (F8)', () => {
  it('holds the build until permissions resolve, then builds once', async () => {
    mockedCapabilities.mockReturnValue({ ...permissionsLoaded, isLoading: true })
    const { rerender } = renderPreview()

    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(renderMock).not.toHaveBeenCalled()
    expect(capturedArgs.value).toHaveLength(0)

    mockedCapabilities.mockReturnValue(permissionsLoaded)
    rerender(previewElement())
    await waitFor(() => expect(renderMock).toHaveBeenCalledTimes(1))
    expect(capturedArgs.value).toHaveLength(1)
    expect(capturedArgs.value[0].includeConfidentialContacts).toBe(true)
  })

  it('treats a permissions error as no confidential access', async () => {
    mockedCapabilities.mockReturnValue({ ...permissionsLoaded, canViewConfidential: false })
    renderPreview()
    await waitFor(() => expect(capturedArgs.value).toHaveLength(1))
    expect(capturedArgs.value[0].includeConfidentialContacts).toBe(false)
  })
})

describe('ReportRail helper copy (M2)', () => {
  it.each([
    [true, 'Adds page 2.'],
    [false, null],
  ] as const)('shows the helper only while On (includeOwnerPage=%s)', async (on, expected) => {
    render(
      <ReportRail includeOwnerPage={on} onToggleOwnerPage={vi.fn()} />
    )
    if (expected === null) {
      expect(screen.queryByText('Adds page 2.')).not.toBeInTheDocument()
    } else {
      expect(screen.getByText(expected)).toBeInTheDocument()
    }
    const chip = screen.getByRole('button', { name: /toggle owner sheet/i })
    expect(chip).toHaveTextContent(on ? 'On' : 'Off')
  })
})
