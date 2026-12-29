// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const emptyAssets: unknown[] = []
  return {
    custom: vi.fn(),
    capabilities: vi.fn(),
    renderHtmlToPdf: vi.fn(),
    buildFieldSheetHtml: vi.fn(),
    listResult: {
      result: { data: emptyAssets },
      query: { isLoading: false },
    },
  }
})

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
    useDataProvider: () => () => ({
      custom: mocks.custom,
      getOne: async () => ({ data: {} }),
      getList: async () => ({ data: [], total: 0 }),
    }),
    useList: () => mocks.listResult,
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

vi.mock('@/hooks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks')>()
  return {
    ...actual,
    useAccessCapabilities: () => mocks.capabilities(),
  }
})

vi.mock('@/components/pdf/chemistry/wellQrCode', () => ({
  buildWeaverQrDataUrl: async () => null,
  buildWellMapsQrDataUrl: async () => null,
  buildGoogleMapsQrDataUrl: async () => null,
}))

vi.mock(
  '@/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument',
  () => ({
    buildFieldSheetHtmlDocument: (args: unknown) => {
      mocks.buildFieldSheetHtml(args)
      return '<html><body></body></html>'
    },
    buildFieldSheetHtmlDocuments: () => '<html><body></body></html>',
  })
)

vi.mock('@/components/pdf/forme/renderer', () => ({
  renderHtmlToPdf: (html: string) => mocks.renderHtmlToPdf(html),
  downloadPdfBytes: (_pdf: Uint8Array, filename: string) => filename,
  pdfBytesToBlob: () => new Blob(['x'], { type: 'application/pdf' }),
}))

import { WellShowPdfPreview } from '@/pages/ocotillo/thing/well-show-pdf-preview'

const details = {
  well: {
    id: 42,
    name: 'WL-0042',
    current_location: { geometry: { coordinates: [-106.7, 32.3] } },
  },
  contacts: [],
  deployments: [],
  sensors: [],
  field_events: [],
}

beforeEach(() => {
  mocks.custom.mockReset()
  mocks.capabilities.mockReturnValue({
    isLoading: false,
    canViewConfidential: true,
    canEditAmp: true,
    canViewAmp: true,
  })
  mocks.renderHtmlToPdf.mockReset()
  mocks.renderHtmlToPdf.mockResolvedValue({
    pdf: new Uint8Array([37, 80, 68, 70]),
    warnings: [],
  })
  mocks.buildFieldSheetHtml.mockReset()
  URL.createObjectURL = vi.fn(() => 'blob:retry-preview')
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  cleanup()
})

describe('preview data-load Retry (defect 1)', () => {
  it('refetches details after a failure and renders once the load succeeds', async () => {
    mocks.custom
      .mockRejectedValueOnce(new Error('details 500'))
      .mockResolvedValueOnce({ data: details })
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/ocotillo/well/pdf-preview/42']}>
          <Routes>
            <Route
              path="/ocotillo/well/pdf-preview/:id"
              element={<WellShowPdfPreview />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    )

    expect(
      await screen.findByText('This well could not be loaded.')
    ).toBeInTheDocument()
    expect(mocks.custom).toHaveBeenCalledTimes(1)
    expect(mocks.buildFieldSheetHtml).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: /retry/i }))

    await waitFor(() => expect(mocks.custom).toHaveBeenCalledTimes(2))
    expect(mocks.custom).toHaveBeenLastCalledWith({
      url: 'thing/water-well/42/details',
      method: 'get',
    })
    await waitFor(() =>
      expect(mocks.renderHtmlToPdf).toHaveBeenCalledTimes(1)
    )
    expect(mocks.buildFieldSheetHtml).toHaveBeenCalledTimes(1)
    expect(
      screen.queryByText('This well could not be loaded.')
    ).not.toBeInTheDocument()
    await waitFor(() =>
      expect(
        screen.getByTitle('Field Compilation Notes preview')
      ).toHaveAttribute('src', 'blob:retry-preview')
    )
  })
})
