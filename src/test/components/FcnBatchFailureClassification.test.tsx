// @vitest-environment jsdom
import * as React from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mockedUseDataProvider = vi.hoisted(() => vi.fn())
const notifyMock = vi.hoisted(() => vi.fn())
const captured = vi.hoisted(() => ({
  renderedHtml: [] as string[],
  downloaded: [] as string[],
}))

vi.mock('@/components/pdf/forme/renderer', () => ({
  renderHtmlToPdf: async (html: string) => {
    captured.renderedHtml.push(html)
    return { pdf: new Uint8Array([37, 80, 68, 70]), warnings: [] }
  },
  downloadPdfBytes: (_pdf: Uint8Array, filename: string) => {
    captured.downloaded.push(filename)
    return filename
  },
  pdfBytesToBlob: () => new Blob(['x'], { type: 'application/pdf' }),
}))

vi.mock('@refinedev/core', async () => {
  const actual =
    await vi.importActual<typeof import('@refinedev/core')>('@refinedev/core')

  return {
    ...actual,
    useDataProvider: () => mockedUseDataProvider(),
    useNotification: () => ({ open: notifyMock }),
  }
})

vi.mock('@refinedev/mui', () => ({
  List: (props: { children?: React.ReactNode }) =>
    React.createElement('div', null, props?.children),
  useAutocomplete: () => ({
    autocompleteProps: { options: [], loading: false },
  }),
}))

vi.mock('@/hooks', () => ({
  useAccessCapabilities: () => ({ canViewConfidential: true }),
  useWellDetails: () => ({ data: undefined, isLoading: false }),
  useSensorDeploymentRows: () => [],
  useSidebarPanelSync: () => ({
    isPanelOpen: false,
    openPanel: vi.fn(),
    closePanel: vi.fn(),
    togglePanel: vi.fn(),
  }),
  useContainerMinWidth: () => false,
}))

vi.mock('@/components/AppBreadcrumb', () => ({ AppBreadcrumb: () => null }))

vi.mock('@/components/pdf/chemistry/wellQrCode', () => ({
  buildWellMapsQrDataUrl: async () => null,
  buildWeaverQrDataUrl: async () => null,
}))

vi.mock('@/pages/ocotillo/thing/components/BatchRouteMap', () => ({
  BatchRouteMap: () => null,
}))

vi.mock('@/pages/ocotillo/thing/components/ExportDialog', () => ({
  ExportDialog: (props: { open?: boolean; onGenerate?: () => void }) =>
    props?.open
      ? React.createElement(
          'button',
          { onClick: () => void props.onGenerate?.() },
          'Generate now'
        )
      : null,
}))

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

import { WellBatchExport } from '@/pages/ocotillo/thing/well-batch-export'

const wells = [
  { id: 4, name: 'WELL-0004', thing_type: 'water-well', release_status: 'public', current_location: { properties: {} }, site_notes: [], notes: [] },
  { id: 5, name: 'WELL-0005', thing_type: 'water-well', release_status: 'public', current_location: { properties: {} }, site_notes: [], notes: [] },
]

const setupProvider = (failedDetailIds: number[]) => {
  const provider = {
    custom: vi.fn(async ({ url }: { url: string }) => {
      const match = url.match(/^thing\/water-well\/(\d+)\/details$/)
      const id = match ? Number(match[1]) : 0
      if (failedDetailIds.includes(id)) throw new Error('500')
      const well = wells.find((entry) => entry.id === id)
      if (!well) throw new Error(`Unexpected details URL: ${url}`)
      return {
        data: {
          well,
          contacts: [],
          deployments: [],
          sensors: [],
          field_events: [],
        },
      }
    }),
    getList: vi.fn(
      async ({
        resource,
        filters,
      }: {
        resource?: string
        filters?: Array<{ value?: string }>
      }) => {
        if (resource === 'thing/water-well') {
          const token = filters?.[0]?.value ?? ''
          const data = wells.filter((well) => well.name.includes(token))
          return { data, total: data.length }
        }
        return { data: [], total: 0 }
      }
    ),
    getOne: vi.fn(
      async ({ resource, id }: { resource?: string; id?: number | string }) => {
        if (resource === 'thing-well') {
          return { data: wells.find((well) => well.id === Number(id)) }
        }
        return { data: null }
      }
    ),
  }

  mockedUseDataProvider.mockReturnValue(() => provider)
  return provider
}

const runBatch = async () => {
  render(React.createElement(WellBatchExport))
  fireEvent.change(screen.getByPlaceholderText(/AB-0001/), {
    target: { value: 'WELL-0004\nWELL-0005' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Resolve Names' }))
  await screen.findByText('2 resolved')
  fireEvent.click(screen.getByRole('button', { name: /Export Field Sheets/ }))
  fireEvent.click(await screen.findByText('Generate now'))
}

describe('BDMS-1636 batch failure classification', () => {
  beforeEach(() => {
    mockedUseDataProvider.mockReset()
    notifyMock.mockReset()
    captured.renderedHtml.length = 0
    captured.downloaded.length = 0
  })

  afterEach(() => {
    cleanup()
  })

  it('labels a resolved well with a failed bundle as a load failure, not not-found', async () => {
    setupProvider([5])
    await runBatch()

    await waitFor(() =>
      expect(notifyMock).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Batch export complete' })
      )
    )

    expect(screen.getByText('WELL-0005 · load failed')).toBeTruthy()
    expect(screen.getByText('1 resolved and 1 failed to load')).toBeTruthy()
    expect(screen.getByText(/1 well could not be loaded:/)).toBeTruthy()
    expect(screen.getByText('WELL-0005')).toBeTruthy()
    expect(screen.queryByText(/not found/i)).toBeNull()

    const calls = notifyMock.mock.calls.map((call) => call[0])
    expect(calls).toEqual([
      {
        type: 'warning',
        message: 'Some wells were skipped',
        description: 'Skipped 1 well: WELL-0005.',
      },
      {
        type: 'success',
        message: 'Batch export complete',
        description: 'Generated 1 PDF file with 1 field sheet.',
      },
    ])
    expect(captured.renderedHtml).toHaveLength(1)
    expect(captured.renderedHtml[0]).toContain('WELL-0004')
    expect(captured.renderedHtml[0]).not.toContain('WELL-0005')
    expect(captured.downloaded).toHaveLength(1)
    expect(captured.downloaded[0]).toMatch(/^FieldSheets_Batch_\d{4}-\d{2}-\d{2}\.pdf$/)
  }, 15000)

  it('emits only the error toast when every bundle fails', async () => {
    setupProvider([4, 5])
    await runBatch()

    await waitFor(() =>
      expect(notifyMock).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Batch export data load failed' })
      )
    )

    expect(screen.getByText('WELL-0004 · load failed')).toBeTruthy()
    expect(screen.getByText('WELL-0005 · load failed')).toBeTruthy()
    expect(screen.getByText('0 resolved and 2 failed to load')).toBeTruthy()
    expect(screen.getByText(/2 wells could not be loaded:/)).toBeTruthy()
    expect(screen.getByText('WELL-0004, WELL-0005')).toBeTruthy()
    expect(screen.queryByText(/not found/i)).toBeNull()

    expect(notifyMock).toHaveBeenCalledTimes(1)
    expect(notifyMock.mock.calls[0][0]).toEqual({
      type: 'error',
      message: 'Batch export data load failed',
      description:
        'No wells could be prepared for PDF export (WELL-0004, WELL-0005 failed).',
    })
    expect(captured.renderedHtml).toHaveLength(0)
    expect(captured.downloaded).toHaveLength(0)
  }, 15000)
})
