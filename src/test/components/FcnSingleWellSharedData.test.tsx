// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { WellPDFActionsButton } from '@/components/Button/WellPDFActions'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { WellCompilationSnapshot } from '@/hooks/useWellCompilationData'
import { WellShowPdfPreview } from '@/pages/ocotillo/thing/well-show-pdf-preview'

const capturedArgs = vi.hoisted(() => ({ value: [] as any[] }))
const hookSnapshot = vi.hoisted(() => ({ value: null as any }))
const mockedCapabilities = vi.hoisted(() => vi.fn())
const mockedMonitoring = vi.hoisted(() => vi.fn())
const notifyOpen = vi.hoisted(() => vi.fn())
const goMock = vi.hoisted(() => vi.fn())

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
URL.createObjectURL = vi.fn(() => 'blob:preview')
URL.revokeObjectURL = vi.fn()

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
    useGo: () => ({ go: goMock }),
    useNotification: () => ({ open: notifyOpen }),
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
  useWellWaterMonitoringReport: () => mockedMonitoring(),
}))

vi.mock(
  '@/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument',
  () => ({
    buildFieldSheetHtmlDocument: (args: Record<string, any>) => {
      capturedArgs.value.push(args)
      return '<html><body></body></html>'
    },
    buildFieldSheetHtmlDocuments: () => '<html><body></body></html>',
  })
)

vi.mock('@/components/pdf/forme/renderer', () => ({
  renderHtmlToPdf: async () => ({
    pdf: new Uint8Array([37, 80, 68, 70]),
    warnings: [],
  }),
  downloadPdfBytes: (_pdf: Uint8Array, filename: string) => filename,
  pdfBytesToBlob: () => new Blob(['x'], { type: 'application/pdf' }),
}))

vi.mock('@/components/pdf/chemistry', () => ({
  CHEMISTRY_REPORT_DEFAULT_SECTIONS: {
    waterLevels: true,
    continuousMonitoring: true,
  },
  downloadWaterMonitoringReport: async () => 'wmr.pdf',
}))

vi.mock('@/components/pdf/chemistry/wellQrCode', () => ({
  buildWeaverQrDataUrl: () => Promise.resolve(null),
  buildGoogleMapsQrDataUrl: () => Promise.resolve(null),
  buildWellMapsQrDataUrl: () => Promise.resolve(null),
}))

const snapshot = {
  well: {
    id: 42,
    name: 'WL-0042',
    current_location: { geometry: { coordinates: [-106.7, 32.3] } },
  } as any,
  details: undefined,
  rows: [
    {
      id: 2,
      observation_datetime: '2026-03-04T17:00:00.000Z',
      depth_to_water_bgs: 8,
      sample_id: 102,
    },
    {
      id: 1,
      observation_datetime: '2025-01-10T17:00:00.000Z',
      depth_to_water_bgs: 9,
      sample_id: 101,
    },
  ] as any,
  chartSeries: [],
  yearSpan: '2025\u20132026',
  contacts: [{ id: 1, name: 'Site contact' }],
  assets: [{ id: 11, filename: 'well.png' }],
  sensorDeployments: [],
  sampleMethodsBySampleId: { 101: 'Steel tape', 102: 'Electric tape' },
  sampleContactsBySampleId: {
    101: { id: 101, name: 'Mapped Crew 101' },
    102: { id: 102, name: 'Mapped Crew 102' },
  },
  fieldStaffContact: { id: 102, name: 'Mapped Crew 102' },
  qrDataUrl: 'data:image/png;base64,qr',
  mapsQrDataUrl: 'data:image/png;base64,maps',
  isLoading: false,
  progress: 100,
} as unknown as WellCompilationSnapshot

const viewer = {
  isLoading: false,
  canViewConfidential: false,
  canEditAmp: false,
  canViewAmp: true,
}

const editor = {
  isLoading: false,
  canViewConfidential: true,
  canEditAmp: true,
  canViewAmp: true,
}

const monitoring = () => ({
  reportYear: 2026,
  hasChemistry: false,
  isLoading: false,
  fetchObservations: vi.fn(async () => []),
  fetchStandards: vi.fn(async () => []),
  fetchWaterLevels: vi.fn(async () => []),
  fetchContinuous: vi.fn(async () => null),
})

const renderPreview = (entry = '/ocotillo/well/pdf-preview/42') =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route
          path="/ocotillo/well/pdf-preview/:id"
          element={<WellShowPdfPreview />}
        />
      </Routes>
    </MemoryRouter>
  )

const renderActions = () =>
  render(
    <TooltipProvider>
      <MemoryRouter initialEntries={['/ocotillo/well/show/42']}>
        <Routes>
          <Route
            path="/ocotillo/well/show/:id"
            element={<WellPDFActionsButton snapshot={snapshot} />}
          />
        </Routes>
      </MemoryRouter>
    </TooltipProvider>
  )

// HTML title is a per-action random PDF filename, so parity compares everything else.
const withoutTitle = (args: Record<string, unknown>) => {
  const { title: _title, ...rest } = args
  return rest
}

describe('single-well field sheet shared snapshot parity', () => {
  beforeEach(() => {
    capturedArgs.value = []
    hookSnapshot.value = snapshot
    mockedCapabilities.mockReturnValue(viewer)
    mockedMonitoring.mockImplementation(monitoring)
    notifyOpen.mockClear()
    goMock.mockClear()
  })

  it('renders preview and both download surfaces from identical args for owner on and off (viewer)', async () => {
    const user = userEvent.setup()
    const { unmount } = renderPreview()

    await waitFor(() => expect(capturedArgs.value).toHaveLength(1))
    const previewOn = capturedArgs.value[0]
    expect(previewOn.includeOwnerPage).toBe(true)
    expect(previewOn.includeConfidentialContacts).toBe(false)
    expect(previewOn.observations).toBe(snapshot.rows)
    expect(previewOn.fieldStaffContact).toBe(snapshot.fieldStaffContact)
    expect(previewOn.yearSpan).toBe(snapshot.yearSpan)
    expect(previewOn.qrDataUrl).toBe(snapshot.qrDataUrl)
    expect(previewOn.mapsQrDataUrl).toBe(snapshot.mapsQrDataUrl)
    expect(previewOn.sampleMethodsBySampleId).toBe(
      snapshot.sampleMethodsBySampleId
    )
    expect(previewOn.title).toMatch(/^WL-0042_[0-9a-f]{8}\.pdf$/)

    await user.click(screen.getByRole('button', { name: /download pdf/i }))
    await waitFor(() => expect(capturedArgs.value).toHaveLength(2))
    expect(withoutTitle(capturedArgs.value[1])).toEqual(withoutTitle(previewOn))

    await user.click(screen.getByLabelText('Toggle owner sheet'))
    await waitFor(() => expect(capturedArgs.value).toHaveLength(3))
    const previewOff = capturedArgs.value[2]
    expect(previewOff.includeOwnerPage).toBe(false)
    expect(previewOff.observations).toBe(previewOn.observations)

    await user.click(screen.getByRole('button', { name: /download pdf/i }))
    await waitFor(() => expect(capturedArgs.value).toHaveLength(4))
    expect(withoutTitle(capturedArgs.value[3])).toEqual(withoutTitle(previewOff))
    unmount()

    capturedArgs.value = []
    cleanup()
    renderActions()

    await user.click(
      screen.getByRole('button', { name: /download field sheet/i })
    )
    await waitFor(() => expect(capturedArgs.value).toHaveLength(1))
    expect(withoutTitle(capturedArgs.value[0])).toEqual(withoutTitle(previewOn))

    await user.click(
      screen.getByRole('checkbox', { name: /include owner sheet/i })
    )
    await user.click(
      screen.getByRole('button', { name: /download field sheet/i })
    )
    await waitFor(() => expect(capturedArgs.value).toHaveLength(2))
    expect(withoutTitle(capturedArgs.value[1])).toEqual(withoutTitle(previewOff))
  })

  it('passes confidential contacts consistently for an editor on every surface', async () => {
    const user = userEvent.setup()
    mockedCapabilities.mockReturnValue(editor)
    const { unmount } = renderPreview()

    await waitFor(() => expect(capturedArgs.value).toHaveLength(1))
    const previewArgs = capturedArgs.value[0]
    expect(previewArgs.includeConfidentialContacts).toBe(true)

    await user.click(screen.getByRole('button', { name: /download pdf/i }))
    await waitFor(() => expect(capturedArgs.value).toHaveLength(2))
    expect(withoutTitle(capturedArgs.value[1])).toEqual(withoutTitle(previewArgs))
    unmount()

    capturedArgs.value = []
    cleanup()
    renderActions()

    expect(
      screen.getByRole('button', { name: /download field sheet/i })
    ).toBeEnabled()
    await user.click(
      screen.getByRole('button', { name: /download field sheet/i })
    )
    await waitFor(() => expect(capturedArgs.value).toHaveLength(1))
    expect(withoutTitle(capturedArgs.value[0])).toEqual(withoutTitle(previewArgs))
  })

  it('initializes owner off from the preview query and uses it for preview and download', async () => {
    const user = userEvent.setup()
    renderPreview('/ocotillo/well/pdf-preview/42?owner=off')

    await waitFor(() => expect(capturedArgs.value).toHaveLength(1))
    expect(capturedArgs.value[0].includeOwnerPage).toBe(false)

    await user.click(screen.getByRole('button', { name: /download pdf/i }))
    await waitFor(() => expect(capturedArgs.value).toHaveLength(2))
    expect(withoutTitle(capturedArgs.value[1])).toEqual(withoutTitle(capturedArgs.value[0]))
    expect(capturedArgs.value[1].includeOwnerPage).toBe(false)
  })

  it('keeps preview download gated when the user cannot view amp reports', async () => {
    mockedCapabilities.mockReturnValue({
      ...viewer,
      canViewAmp: false,
    })
    renderPreview()

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /download pdf/i })
      ).toBeDisabled()
    )
    expect(capturedArgs.value[0]?.includeConfidentialContacts).toBe(false)
  })
})
