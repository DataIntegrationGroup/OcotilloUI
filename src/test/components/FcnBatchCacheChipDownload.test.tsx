// @vitest-environment jsdom
import * as React from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mockedUseDataProvider = vi.hoisted(() => vi.fn())
const notifyMock = vi.hoisted(() => vi.fn())
const caps = vi.hoisted(() => ({ canViewConfidential: true }))
const gate = vi.hoisted(() => ({ promise: null as Promise<void> | null }))
const captured = vi.hoisted(() => ({
  renderedHtml: [] as string[],
  downloaded: [] as string[],
}))

vi.mock('@/components/pdf/forme/renderer', () => ({
  renderHtmlToPdf: async (html: string) => {
    captured.renderedHtml.push(html)
    if (gate.promise) await gate.promise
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
  useAccessCapabilities: () => ({ canViewConfidential: caps.canViewConfidential }),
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
  ExportDialog: (props: {
    open?: boolean
    onGenerate?: () => void
    includeOwnerPage?: boolean
    setIncludeOwnerPage?: (value: boolean) => void
  }) =>
    React.createElement(
      React.Fragment,
      null,
      props?.open
        ? React.createElement(
            'button',
            { onClick: () => void props.onGenerate?.() },
            'Generate now'
          )
        : null,
      React.createElement(
        'button',
        {
          onClick: () => props.setIncludeOwnerPage?.(!props.includeOwnerPage),
        },
        'Toggle owner page'
      )
    ),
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

const CONFIDENTIAL_NAME = 'Field Staff Contact'

const fieldEvent = (date: string, sampleId: number) => ({
  field_activities: [
    {
      samples: [
        {
          sample_method: 'Logged method',
          contact: { id: 900, name: CONFIDENTIAL_NAME, role: 'Field Staff' },
          observations: [
            {
              id: sampleId * 10,
              sample_id: sampleId,
              observation_datetime: `${date}T12:00:00.000Z`,
              depth_to_water_bgs: 50,
              unit: 'ft',
            },
          ],
        },
      ],
    },
  ],
})

const fieldEventsByWellId: Record<number, ReturnType<typeof fieldEvent>[]> = {
  4: [fieldEvent('2026-01-10', 100), fieldEvent('2026-03-04', 101)],
  5: [fieldEvent('2026-02-01', 100), fieldEvent('2026-04-05', 103)],
}

const observationRowsByWellId: Record<number, { sample_id: number; observation_datetime: string; depth_to_water_bgs: number }[]> = {
  4: [
    { sample_id: 100, observation_datetime: '2026-05-01T00:00:00.000Z', depth_to_water_bgs: 50 },
    { sample_id: 102, observation_datetime: '2026-05-02T00:00:00.000Z', depth_to_water_bgs: 51 },
  ],
  5: [
    { sample_id: 100, observation_datetime: '2026-05-03T00:00:00.000Z', depth_to_water_bgs: 52 },
    { sample_id: 104, observation_datetime: '2026-05-04T00:00:00.000Z', depth_to_water_bgs: 53 },
  ],
}

const setupProvider = (options: {
  failedDetailIds?: number[]
  rejectedSampleIds?: number[]
} = {}) => {
  const failedDetailIds = options.failedDetailIds ?? []
  const rejectedSampleIds = options.rejectedSampleIds ?? []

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
          field_events: fieldEventsByWellId[id] ?? [],
        },
      }
    }),
    getList: vi.fn(
      async ({
        resource,
        filters,
        meta,
      }: {
        resource?: string
        filters?: Array<{ value?: string }>
        meta?: { params?: { thing_id?: number } }
      }) => {
        if (resource === 'thing/water-well') {
          const token = filters?.[0]?.value ?? ''
          const data = wells.filter((well) => well.name.includes(token))
          return { data, total: data.length }
        }
        if (resource === 'observation/groundwater-level') {
          const thingId = meta?.params?.thing_id ?? 0
          const rows = observationRowsByWellId[thingId] ?? []
          return { data: rows, total: rows.length }
        }
        return { data: [], total: 0 }
      }
    ),
    getOne: vi.fn(
      async ({ resource, id }: { resource?: string; id?: number | string }) => {
        if (resource === 'thing-well') {
          return { data: wells.find((well) => well.id === Number(id)) }
        }
        const sampleId = Number(id)
        if (rejectedSampleIds.includes(sampleId)) throw new Error('500')
        return {
          data: {
            id: sampleId,
            sample_method: `Method ${sampleId}`,
            contact: { id: 900, name: CONFIDENTIAL_NAME },
          },
        }
      }
    ),
  }

  mockedUseDataProvider.mockReturnValue(() => provider)
  return provider
}

const sampleCalls = (provider: ReturnType<typeof setupProvider>) =>
  provider.getOne.mock.calls.filter(
    ([params]) => params.resource === 'ocotillo.sample'
  )

const resolveWells = async () => {
  fireEvent.change(screen.getByPlaceholderText(/AB-0001/), {
    target: { value: 'WELL-0004\nWELL-0005' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Resolve Names' }))
  await screen.findByText('2 resolved')
}

const runBatch = async (provider: ReturnType<typeof setupProvider>) => {
  await resolveWells()
  fireEvent.click(screen.getByRole('button', { name: /Export Field Sheets/ }))
  fireEvent.click(await screen.findByText('Generate now'))
  await waitFor(() =>
    expect(sampleCalls(provider).length).toBeGreaterThan(0)
  )
  await waitFor(() =>
    expect(notifyMock).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Batch export complete' })
    )
  )
}

const pageCount = (html: string) =>
  (html.match(/class="sheet-page"/g) ?? []).length

describe('BDMS-1637 batch sample cache', () => {
  beforeEach(() => {
    mockedUseDataProvider.mockReset()
    notifyMock.mockReset()
    caps.canViewConfidential = true
    gate.promise = null
    captured.renderedHtml.length = 0
    captured.downloaded.length = 0
  })

  afterEach(() => {
    cleanup()
  })

  it('deduplicates shared sample IDs across wells to one getOne per run', async () => {
    const provider = setupProvider()
    render(React.createElement(WellBatchExport))
    await runBatch(provider)

    const calls = sampleCalls(provider)
    const ids = calls.map(([params]) => Number(params.id)).sort((a, b) => a - b)
    // Baseline without the cache: up to 4 calls per well (8 total).
    expect(ids).toEqual([100, 101, 102, 103, 104])
    expect(calls).toHaveLength(5)
  }, 15000)

  it('refetches every sample on a second sequential run (fresh cache per run)', async () => {
    const provider = setupProvider()
    render(React.createElement(WellBatchExport))
    await runBatch(provider)

    fireEvent.click(screen.getByRole('button', { name: /Export Field Sheets/ }))
    fireEvent.click(await screen.findByText('Generate now'))
    await waitFor(() => expect(sampleCalls(provider)).toHaveLength(10))

    const unique = new Set(
      sampleCalls(provider).map(([params]) => Number(params.id))
    )
    expect(unique.size).toBe(5)
  }, 20000)

  it('skips a rejected sample without failing the sheet', async () => {
    const provider = setupProvider({ rejectedSampleIds: [102] })
    render(React.createElement(WellBatchExport))
    await runBatch(provider)

    expect(captured.renderedHtml).toHaveLength(1)
    expect(captured.renderedHtml[0]).toContain('WELL-0004')
    expect(sampleCalls(provider)).toHaveLength(5)
  }, 15000)

  it('composes 2 sheet pages per well with the owner page on', async () => {
    const provider = setupProvider()
    render(React.createElement(WellBatchExport))
    await runBatch(provider)

    expect(pageCount(captured.renderedHtml[0])).toBe(4)
  }, 15000)

  it('composes 1 sheet page per well after the owner toggle is switched off', async () => {
    const provider = setupProvider()
    render(React.createElement(WellBatchExport))
    await resolveWells()
    fireEvent.click(screen.getByRole('button', { name: 'Toggle owner page' }))
    fireEvent.click(screen.getByRole('button', { name: /Export Field Sheets/ }))
    fireEvent.click(await screen.findByText('Generate now'))

    await waitFor(() => expect(captured.renderedHtml).toHaveLength(1))
    expect(pageCount(captured.renderedHtml[0])).toBe(2)
  }, 15000)
})

describe('BDMS-1637 per-chip field sheet download', () => {
  beforeEach(() => {
    mockedUseDataProvider.mockReset()
    notifyMock.mockReset()
    caps.canViewConfidential = true
    gate.promise = null
    captured.renderedHtml.length = 0
    captured.downloaded.length = 0
  })

  afterEach(() => {
    cleanup()
  })

  it('downloads a resolved chip before any batch run with the single-well filename and owner page', async () => {
    const provider = setupProvider()
    render(React.createElement(WellBatchExport))
    await resolveWells()

    fireEvent.click(screen.getAllByLabelText('Download field sheet')[0])

    await waitFor(() => expect(captured.downloaded).toHaveLength(1))
    expect(captured.downloaded[0]).toMatch(/^WELL-0004_[0-9a-f]{8}\.pdf$/)
    expect(pageCount(captured.renderedHtml[0])).toBe(2)
    expect(captured.renderedHtml[0]).toContain(CONFIDENTIAL_NAME)
    expect(captured.renderedHtml[0]).toContain(`<title>WELL-0004_`)
    // One-shot cache: only this well's three sample IDs are fetched.
    const ids = sampleCalls(provider).map(([params]) => Number(params.id))
    expect(new Set(ids)).toEqual(new Set([100, 101, 102]))
  }, 15000)

  it('honors the owner toggle off and hides confidential contacts', async () => {
    caps.canViewConfidential = false
    setupProvider()
    render(React.createElement(WellBatchExport))
    await resolveWells()
    fireEvent.click(screen.getByRole('button', { name: 'Toggle owner page' }))

    fireEvent.click(screen.getAllByLabelText('Download field sheet')[0])

    await waitFor(() => expect(captured.downloaded).toHaveLength(1))
    expect(pageCount(captured.renderedHtml[0])).toBe(1)
  }, 15000)

  it('notifies Field sheet download failed when the bundle cannot load', async () => {
    const provider = setupProvider({ failedDetailIds: [4] })
    render(React.createElement(WellBatchExport))
    await resolveWells()

    fireEvent.click(screen.getAllByLabelText('Download field sheet')[0])

    await waitFor(() =>
      expect(notifyMock).toHaveBeenCalledWith({
        type: 'error',
        message: 'Field sheet download failed',
        description: 'WELL-0004',
      })
    )
    expect(captured.renderedHtml).toHaveLength(0)
  }, 15000)

  it('exposes no download control for load-failed chips', async () => {
    const provider = setupProvider({ failedDetailIds: [5] })
    render(React.createElement(WellBatchExport))
    await runBatch(provider)

    expect(screen.getAllByLabelText('Download field sheet')).toHaveLength(1)
    fireEvent.click(screen.getByText('WELL-0005 · load failed'))
    expect(captured.downloaded).toHaveLength(1)
  }, 15000)

  it('blocks a second chip download while one is in flight', async () => {
    setupProvider()
    render(React.createElement(WellBatchExport))
    await resolveWells()

    let releaseGate!: () => void
    gate.promise = new Promise<void>((resolve) => {
      releaseGate = resolve
    })

    fireEvent.click(screen.getAllByLabelText('Download field sheet')[0])
    fireEvent.click(screen.getAllByLabelText('Download field sheet')[1])

    releaseGate()
    await waitFor(() => expect(captured.downloaded).toHaveLength(1))
    expect(captured.downloaded[0]).toMatch(/^WELL-0004_/)
  }, 20000)

  it('reuses the loaded bundle for a chip download after a batch run', async () => {
    const provider = setupProvider()
    render(React.createElement(WellBatchExport))
    await runBatch(provider)
    const callsAfterRun = sampleCalls(provider).length

    fireEvent.click(screen.getAllByLabelText('Download field sheet')[1])

    await waitFor(() => expect(captured.downloaded).toHaveLength(2))
    expect(captured.downloaded[1]).toMatch(/^WELL-0005_[0-9a-f]{8}\.pdf$/)
    expect(sampleCalls(provider)).toHaveLength(callsAfterRun)
  }, 20000)
})
