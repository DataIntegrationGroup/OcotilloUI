// @vitest-environment jsdom

import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockedCapabilities = vi.hoisted(() => vi.fn())
const mockedWaterMonitoring = vi.hoisted(() => vi.fn())
const capturedSheetProps = vi.hoisted(() => ({
  value: [] as Array<Record<string, any>>,
}))

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.mock(
  '@/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument',
  () => ({
    buildFieldSheetHtmlDocument: (args: Record<string, any>) => {
      capturedSheetProps.value.push(args)
      return '<html><body></body></html>'
    },
    buildFieldSheetHtmlDocuments: () => '<html><body></body></html>',
  })
)

vi.mock('@/components/pdf/forme/renderer', () => ({
  renderHtmlToPdf: async (html: string, opts?: Record<string, any>) => {
    void html
    void opts
    return { pdf: new Uint8Array([37, 80, 68, 70]), warnings: [] }
  },
  downloadPdfBytes: (_pdf: Uint8Array, filename: string) => filename,
  pdfBytesToBlob: () => new Blob(['x'], { type: 'application/pdf' }),
}))
const notifyOpen = vi.hoisted(() => vi.fn())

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
    useNotification: () => ({ open: notifyOpen }),
    useDataProvider: () => {
      const provider: any = () => provider
      provider.getOne = async () => ({ data: {} })
      provider.getList = async () => ({ data: [], total: 0 })
      return provider
    },
  }
})

vi.mock('@/hooks', () => ({
  useAccessCapabilities: () => mockedCapabilities(),
  useWellWaterMonitoringReport: (args: unknown) => mockedWaterMonitoring(args),
}))

vi.mock('@/components/pdf/fieldCompilation/FieldSheetDocument', () => ({
  FieldSheetDocument: (props: Record<string, any>) => {
    capturedSheetProps.value.push(props)
    return null
  },
  pagesFor: () => ['field-sheet'],
}))

vi.mock('@/components/pdf/fonts', () => ({
  loadPdfFonts: () => Promise.resolve(),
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

vi.mock('@/components/pdf/fieldCompilation/hydrographPdf', () => ({
  useHydrographPdf: () => ({
    element: null,
    build: vi.fn(() => Promise.resolve(null)),
    onError: vi.fn(),
  }),
  hydrographImageOf: () => null,
}))

vi.mock('@react-pdf/renderer', () => ({
  pdf: (element: any) => {
    capturedSheetProps.value.push(element?.props ?? {})
    return { toBlob: () => Promise.resolve(new Blob(['x'])) }
  },
  PDFViewer: ({ children }: { children?: React.ReactNode }) => children,
}))

import { WellPDFActionsButton } from '@/components/Button/WellPDFActions'
import { WellPDFDownloadButton } from '@/components/Button/WellPDFDownload'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { WellCompilationSnapshot } from '@/hooks/useWellCompilationData'
import type { IContact, IObservation, IWell } from '@/interfaces/ocotillo'

const well: IWell = { id: 42, name: 'Test Well' } as unknown as IWell
const contacts: IContact[] = []
const observations: Partial<IObservation>[] = []

const snapshot: WellCompilationSnapshot = {
  well,
  details: undefined,
  rows: observations as WellCompilationSnapshot['rows'],
  chartSeries: [],
  yearSpan: '',
  contacts,
  assets: [],
  sensorDeployments: [],
  sampleMethodsBySampleId: {},
  sampleContactsBySampleId: {},
  fieldStaffContact: undefined,
  qrDataUrl: undefined,
  mapsQrDataUrl: null,
  isLoading: false,
  progress: 100,
}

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

describe('single-well field-sheet authorization (BDMS-1636)', () => {
  beforeEach(() => {
    mockedCapabilities.mockReset()
    mockedWaterMonitoring.mockReset()
    notifyOpen.mockReset()
    capturedSheetProps.value.length = 0
    URL.createObjectURL = vi.fn(() => 'blob:mock')
    URL.revokeObjectURL = vi.fn()
    mockedWaterMonitoring.mockReturnValue({
      reportYear: 2026,
      hasChemistry: true,
      isLoading: false,
      fetchObservations: async () => [],
      fetchStandards: async () => [],
      fetchWaterLevels: async () => [],
      fetchContinuous: async () => null,
    })
  })

  it('viewer (canViewAmp) is allowed to preview and download', async () => {
    mockedCapabilities.mockReturnValue({
      isLoading: false,
      canViewAmp: true,
      canEditAmp: false,
      canViewConfidential: false,
    })
    renderActions()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Preview PDF' })).toBeEnabled()
    )
    const download = screen.getByRole('button', {
      name: /download field sheet/i,
    })
    expect(download).toBeEnabled()
  })

  it('editor (canViewAmp and canEditAmp) is allowed to preview and download', async () => {
    mockedCapabilities.mockReturnValue({
      isLoading: false,
      canViewAmp: true,
      canEditAmp: true,
      canViewConfidential: true,
    })
    renderActions()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Preview PDF' })).toBeEnabled()
    )
    const download = screen.getByRole('button', {
      name: /download field sheet/i,
    })
    expect(download).toBeEnabled()
  })

  it('unauthorized role is denied both actions', async () => {
    mockedCapabilities.mockReturnValue({
      isLoading: false,
      canViewAmp: false,
      canEditAmp: false,
      canViewConfidential: false,
    })
    renderActions()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Preview PDF' })).toBeDisabled()
    )
    const download = screen.getByRole('button', {
      name: /download field sheet/i,
    })
    expect(download).toBeDisabled()
  })

  it('confidential path is unchanged: canViewConfidential drives sanitizeContacts gate', async () => {
    mockedCapabilities.mockReturnValue({
      isLoading: false,
      canViewAmp: true,
      canEditAmp: false,
      canViewConfidential: true,
    })
    const user = userEvent.setup()
    renderActions()
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /download field sheet/i })
      ).toBeEnabled()
    )
    await user.click(
      screen.getByRole('button', { name: /download field sheet/i })
    )
    await waitFor(() => expect(capturedSheetProps.value).toHaveLength(1))
    expect(capturedSheetProps.value[0]!.includeConfidentialContacts).toBe(true)

    mockedCapabilities.mockReturnValue({
      isLoading: false,
      canViewAmp: true,
      canEditAmp: false,
      canViewConfidential: false,
    })
    capturedSheetProps.value.length = 0
    render(
      <WellPDFDownloadButton snapshot={snapshot} includeOwnerPage={true} />
    )
    await user.click(screen.getByRole('button', { name: /download pdf/i }))
    await waitFor(() => expect(capturedSheetProps.value).toHaveLength(1))
    expect(capturedSheetProps.value[0]!.includeConfidentialContacts).toBe(false)
  })
})
