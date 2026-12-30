// @vitest-environment jsdom

import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import React from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WellPDFActionsButton } from '@/components/Button/WellPDFActions'
import { WellPDFDownloadButton } from '@/components/Button/WellPDFDownload'
import userEvent from '@testing-library/user-event'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { WellCompilationSnapshot } from '@/hooks/useWellCompilationData'

const mocks = vi.hoisted(() => ({
  renderHtmlToPdf: vi.fn(),
  downloadPdfBytes: vi.fn((_pdf: Uint8Array, filename: string) => filename),
  notifyOpen: vi.fn(),
  capabilities: vi.fn(),
  monitoring: vi.fn(),
}))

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
    useNotification: () => ({ open: mocks.notifyOpen }),
    useDataProvider: () => {
      function provider() {
        return provider
      }
      return Object.assign(provider, {
        getOne: async () => ({ data: {} }),
        getList: async () => ({ data: [], total: 0 }),
      })
    },
  }
})

vi.mock('@/hooks', () => ({
  useAccessCapabilities: () => mocks.capabilities(),
  useWellWaterMonitoringReport: (args: unknown) => mocks.monitoring(args),
}))

vi.mock(
  '@/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument',
  () => ({
    buildFieldSheetHtmlDocument: () => '<html><body></body></html>',
    buildFieldSheetHtmlDocuments: () => '<html><body></body></html>',
  })
)

vi.mock('@/components/pdf/forme/renderer', () => ({
  renderHtmlToPdf: (html: string) => mocks.renderHtmlToPdf(html),
  downloadPdfBytes: (pdf: Uint8Array, filename: string) =>
    mocks.downloadPdfBytes(pdf, filename),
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

const pendingRender = () => {
  let resolve!: (value: { pdf: Uint8Array; warnings: string[] }) => void
  mocks.renderHtmlToPdf.mockReturnValueOnce(
    new Promise((done) => {
      resolve = done
    })
  )
  return () => resolve({ pdf: new Uint8Array([37, 80, 68, 70]), warnings: [] })
}

beforeEach(() => {
  mocks.renderHtmlToPdf.mockReset()
  mocks.downloadPdfBytes.mockClear()
  mocks.notifyOpen.mockClear()
  mocks.capabilities.mockReturnValue({
    isLoading: false,
    canViewConfidential: true,
    canEditAmp: true,
    canViewAmp: true,
  })
  mocks.monitoring.mockReturnValue({
    reportYear: 2026,
    hasChemistry: false,
    isLoading: false,
    fetchObservations: async () => [],
    fetchStandards: async () => [],
    fetchWaterLevels: async () => [],
    fetchContinuous: async () => null,
  })
})

afterEach(() => {
  cleanup()
})

describe('download in-flight guard (defect 4)', () => {
  it('saves one PDF for two rapid header download activations', async () => {
    const release = pendingRender()
    render(<WellPDFDownloadButton snapshot={snapshot} />)

    const button = screen.getByRole('button', { name: /download pdf/i })
    act(() => {
      button.click()
      button.click()
    })

    await waitFor(() =>
      expect(mocks.renderHtmlToPdf).toHaveBeenCalledTimes(1)
    )
    release()
    await waitFor(() =>
      expect(mocks.downloadPdfBytes).toHaveBeenCalledTimes(1)
    )
    expect(mocks.downloadPdfBytes).toHaveBeenCalledTimes(1)
  })

  it('saves one PDF for two rapid actions download activations', async () => {
    const release = pendingRender()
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

    const button = screen.getByRole('button', {
      name: /download field sheet/i,
    })
    act(() => {
      button.click()
      button.click()
    })

    await waitFor(() =>
      expect(mocks.renderHtmlToPdf).toHaveBeenCalledTimes(1)
    )
    release()
    await waitFor(() =>
      expect(mocks.downloadPdfBytes).toHaveBeenCalledTimes(1)
    )
    expect(mocks.downloadPdfBytes).toHaveBeenCalledTimes(1)
  })
})

describe('post-download click cooldown (defect 4 queued-click window)', () => {
  const resolvedRender = () =>
    mocks.renderHtmlToPdf.mockResolvedValue({
      pdf: new Uint8Array([37, 80, 68, 70]),
      warnings: [],
    })

  it('rejects a header click after completion within the 500 ms cooldown', async () => {
    resolvedRender()
    const user = userEvent.setup()
    render(<WellPDFDownloadButton snapshot={snapshot} />)

    const button = screen.getByRole('button', { name: /download pdf/i })
    await user.click(button)
    await waitFor(() =>
      expect(mocks.downloadPdfBytes).toHaveBeenCalledTimes(1)
    )

    expect(button).toBeDisabled()
    expect(button).toHaveTextContent('Generating…')
    await user.click(button)
    expect(mocks.renderHtmlToPdf).toHaveBeenCalledTimes(1)
    expect(mocks.downloadPdfBytes).toHaveBeenCalledTimes(1)
  })

  it('accepts a header click after the cooldown recovers the button', async () => {
    resolvedRender()
    const user = userEvent.setup()
    render(<WellPDFDownloadButton snapshot={snapshot} />)

    const button = screen.getByRole('button', { name: /download pdf/i })
    await user.click(button)
    await waitFor(() =>
      expect(mocks.downloadPdfBytes).toHaveBeenCalledTimes(1)
    )
    expect(button).toBeDisabled()

    await waitFor(() => expect(button).not.toBeDisabled(), { timeout: 1500 })
    expect(button).toHaveTextContent('Download PDF')
    await user.click(button)
    await waitFor(() =>
      expect(mocks.downloadPdfBytes).toHaveBeenCalledTimes(2)
    )
    expect(mocks.renderHtmlToPdf).toHaveBeenCalledTimes(2)
  })

  it('rejects an actions click after completion within the 500 ms cooldown', async () => {
    resolvedRender()
    const user = userEvent.setup()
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

    const button = screen.getByRole('button', {
      name: /download field sheet/i,
    })
    await user.click(button)
    await waitFor(() =>
      expect(mocks.downloadPdfBytes).toHaveBeenCalledTimes(1)
    )

    expect(button).toBeDisabled()
    await user.click(button)
    expect(mocks.renderHtmlToPdf).toHaveBeenCalledTimes(1)
    expect(mocks.downloadPdfBytes).toHaveBeenCalledTimes(1)
  })

  it('accepts an actions click after the cooldown recovers the button', async () => {
    resolvedRender()
    const user = userEvent.setup()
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

    const button = screen.getByRole('button', {
      name: /download field sheet/i,
    })
    await user.click(button)
    await waitFor(() =>
      expect(mocks.downloadPdfBytes).toHaveBeenCalledTimes(1)
    )
    expect(button).toBeDisabled()

    await waitFor(() => expect(button).not.toBeDisabled(), { timeout: 1500 })
    await user.click(button)
    await waitFor(() =>
      expect(mocks.downloadPdfBytes).toHaveBeenCalledTimes(2)
    )
    expect(mocks.renderHtmlToPdf).toHaveBeenCalledTimes(2)
  })
})
