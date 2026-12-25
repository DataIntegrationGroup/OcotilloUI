// @vitest-environment jsdom
/**
 * BDMS-1634 Copilot review 6378287350 (comment 4951606064): the batch export
 * page must not prepare or poll hydrograph PNGs anymore, because the
 * one-page field compilation packet discards `hydrographImage`. These tests
 * drive the real `WellBatchExport` page against a mocked ocotillo data
 * provider and assert:
 *   1. export still completes with the field-sheet payload unchanged (the
 *      compatibility prop on FieldCompilationNotesPdf is retained by the
 *      component; the batch call site no longer computes an image to pass),
 *   2. the 8-second `hydrographImagesRef` polling loop never runs, including
 *      the boundary case where observations carry depth-to-water data that
 *      used to require a hydrograph, and the empty/no-data cases.
 */
import { createElement } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const harness = vi.hoisted(() => ({
  open: vi.fn(),
  searchOptions: [] as unknown[],
  provider: null as any,
  pdfElements: [] as any[],
  renderedHtml: [] as string[],
}))

vi.mock('@/components/pdf/chemistry/wellQrCode', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
}))

vi.mock('@/components/pdf/forme/renderer', () => ({
  renderHtmlToPdf: async (html: string) => {
    harness.renderedHtml.push(html)
    return { pdf: new Uint8Array([37, 80, 68, 70]), warnings: [] }
  },
  downloadPdfBytes: (_pdf: Uint8Array, filename: string) => filename,
  pdfBytesToBlob: () => new Blob(['x'], { type: 'application/pdf' }),
}))

vi.mock('@refinedev/core', async () => {
  const actual =
    await vi.importActual<typeof import('@refinedev/core')>('@refinedev/core')

  return {
    ...actual,
    useNotification: () => ({ open: harness.open }),
    useDataProvider: () => () => harness.provider,
  }
})

vi.mock('@refinedev/mui', () => ({
  List: ({ children }: { children?: unknown }) =>
    createElement('div', null, children as never),
  useAutocomplete: () => ({
    autocompleteProps: { options: harness.searchOptions, loading: false },
  }),
}))

vi.mock('@/hooks', () => ({
  useAccessCapabilities: () => ({ canViewConfidential: true }),
}))

vi.mock('@/components/AppBreadcrumb', () => ({
  AppBreadcrumb: () => createElement('div'),
}))

vi.mock('@/components/pdf/chemistry/wellQrCode', () => ({
  buildWellMapsQrDataUrl: async () => 'data:image/png;base64,QRMOCK',
}))

// The page hands the compiled element tree to `pdf(...)`; @react-pdf/renderer
// never mounts it in tests, so capture the document element and inspect the
// sheet props the batch path built.
vi.mock('@react-pdf/renderer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@react-pdf/renderer')>()),
  pdf: (element: unknown) => {
    harness.pdfElements.push(element)
    return {
      toBlob: async () => new Blob(['%PDF-1.4 mock'], { type: 'application/pdf' }),
    }
  },
}))

vi.mock('@/pages/ocotillo/thing/components/BatchRouteMap', () => ({
  BatchRouteMap: () => createElement('div', { 'data-testid': 'batch-map' }),
}))

import { WellBatchExport } from '@/pages/ocotillo/thing/well-batch-export'

const makeWell = (id: number, name: string) =>
  ({
    id,
    name,
    thing_type: 'water-well',
    release_status: 'public',
    current_location: {
      properties: { utm_coordinates: { easting: 0, northing: 0 } },
    },
    site_notes: [],
    notes: [],
  }) as never

const makeProvider = (observations: Record<string, unknown>[]) => {
  const well = makeWell(1, 'WL-1')
  return {
    custom: vi.fn(async ({ url }: { url: string }) => {
      if (url === 'thing/water-well/1/details') {
        return { data: { well, contacts: [], sensors: [], deployments: [] } }
      }
      throw new Error(`Unexpected custom call: ${url}`)
    }),
    getList: vi.fn(
      async ({ resource }: { resource: string }) =>
        resource === 'observation/groundwater-level'
          ? { data: observations, total: observations.length }
          : { data: [], total: 0 }
    ),
    getOne: vi.fn(async ({ resource }: { resource: string }) =>
      resource === 'thing-well' ? { data: well } : { data: null }
    ),
  }
}

/** Drive the page through resolve -> export and wait for completion. */
const runBatchExport = async () => {
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: 'WL-1' },
  })
  fireEvent.click(screen.getByRole('button', { name: /resolve names/i }))

  await screen.findByText('WL-1')
  fireEvent.click(
    screen.getByRole('button', { name: /export field sheets/i })
  )
  fireEvent.click(await screen.findByRole('button', { name: /generate pdf/i }))

  await waitFor(() =>
    expect(harness.open).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'success',
        message: 'Batch export complete',
      })
    )
  )
}

/** Pre-fix the poll loop ran `window.setTimeout(poll, 100)` every 100ms. */
const pollingRan = () =>
  vi.mocked(window.setTimeout).mock.calls.some(
    (call) => typeof call[0] === 'function' && call[1] === 100
  )

/** The single FieldCompilationNotesPdf element the page passed to pdf(). */
const capturedSheetProps = () => {
  expect(harness.pdfElements).toHaveLength(1)
  const doc = harness.pdfElements[0]
  // <OcotilloDocument>{bundlesForExport.map(<FieldCompilationNotesPdf/>)}</...>
  const children = (doc as any).props.children ?? []
  const sheets = Array.isArray(children) ? children : [children]
  expect(sheets).toHaveLength(1)
  return sheets[0].props as Record<string, unknown>
}

describe('WellBatchExport hydrograph bypass (Copilot 4951606064)', () => {
  beforeEach(() => {
    harness.open.mockClear()
    harness.renderedHtml.length = 0
    harness.pdfElements.length = 0
    harness.searchOptions.length = 0
    harness.searchOptions.push(makeWell(1, 'WL-1'))
    vi.spyOn(window, 'setTimeout')
  })

  it('exports with depth-to-water observations without hydrograph prep or polling', async () => {
    harness.provider = makeProvider([
      {
        observation_datetime: '2026-01-01T00:00:00Z',
        depth_to_water_bgs: 12.5,
      },
      {
        observation_datetime: '2026-01-02T00:00:00Z',
        depth_to_water_bgs: 11.25,
      },
    ])

    render(createElement(WellBatchExport))
    await runBatchExport()

    const html = harness.renderedHtml[0]
    expect(html).toContain('WL-1')
    expect(html).toContain('Hydrograph unavailable')

    // The 8s poll (window.setTimeout(poll, 100)) never runs.
    expect(pollingRan()).toBe(false)
  })

  it('includes the owner sheet by default and lets the export dialog toggle it off', async () => {
    harness.provider = makeProvider([
      { observation_datetime: '2026-01-01T00:00:00Z', depth_to_water_bgs: 12.5 },
    ])

    render(createElement(WellBatchExport))
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'WL-1' },
    })
    fireEvent.click(screen.getByRole('button', { name: /resolve names/i }))
    await screen.findByText('WL-1')
    fireEvent.click(
      screen.getByRole('button', { name: /export field sheets/i })
    )

    const toggle = await screen.findByRole('checkbox', {
      name: 'Include owner sheet',
    })
    expect(toggle).toBeChecked()
    fireEvent.click(toggle)
    expect(toggle).not.toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: /generate pdf/i }))

    await waitFor(() =>
      expect(harness.open).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Batch export complete' })
      )
    )
    expect(harness.renderedHtml[0]).not.toContain("Today's Measurement")
  })

  it('exports without hydrograph prep when observations are empty', async () => {
    harness.provider = makeProvider([])

    render(createElement(WellBatchExport))
    await runBatchExport()

    const html = harness.renderedHtml[0]
    expect(html).toContain('Hydrograph unavailable')
    expect(pollingRan()).toBe(false)
  })

  it('exports without hydrograph prep when observations lack depth-to-water values', async () => {
    harness.provider = makeProvider([
      { observation_datetime: '2026-01-01T00:00:00Z' },
      { depth_to_water_bgs: 'not-a-number' },
    ])

    render(createElement(WellBatchExport))
    await runBatchExport()

    const html = harness.renderedHtml[0]
    expect(html).toContain('WL-1')
    expect(html).toContain('Hydrograph unavailable')
    expect(pollingRan()).toBe(false)
  })
})
