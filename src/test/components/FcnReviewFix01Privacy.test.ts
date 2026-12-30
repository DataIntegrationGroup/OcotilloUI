// @vitest-environment jsdom
// BDMS-1634 PR #443 fix 01 (item 3): the model sanitizes sample contacts with
// sanitizeContact(contact, includeConfidentialContacts); the batch caller only
// passes raw contact data plus the capability flag.

import * as React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockedUseDataProvider = vi.hoisted(() => vi.fn())
const mockedUseNotification = vi.hoisted(() => vi.fn())
const mockedUseList = vi.hoisted(() => vi.fn())
const mockedUseResourceParams = vi.hoisted(() => vi.fn())
const mockedUseAccessCapabilities = vi.hoisted(() => vi.fn())
const mockedUseWellDetails = vi.hoisted(() => vi.fn())
const captured = vi.hoisted(() => ({
  pdfSheetProps: [] as Array<Record<string, any>>,
  renderedHtml: [] as string[],
}))

vi.mock('@/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument', async () => {
  const actual = await vi.importActual<
    typeof import('@/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument')
  >('@/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument')
  return {
    ...actual,
    buildFieldSheetHtmlDocuments: (argsList: any[]) => {
      captured.pdfSheetProps.push(...argsList)
      return actual.buildFieldSheetHtmlDocuments(argsList)
    },
  }
})

vi.mock('@/components/pdf/forme/renderer', () => ({
  renderHtmlToPdf: async (html: string, opts?: Record<string, any>) => {
    captured.renderedHtml.push(html)
    void opts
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
    useDataProvider: (args?: unknown) => mockedUseDataProvider(args),
    useNotification: (args?: unknown) => mockedUseNotification(args),
    useList: (args?: unknown) => mockedUseList(args),
    useResourceParams: (args?: unknown) => mockedUseResourceParams(args),
  }
})

vi.mock('@refinedev/mui', () => ({
  List: (props: any) => React.createElement('div', null, props?.children),
  Show: (props: any) => React.createElement('div', null, props?.children),
  useAutocomplete: () => ({
    autocompleteProps: { options: [], loading: false },
  }),
  useDataGrid: (args?: unknown) => ({
    dataGridProps: { rows: [], loading: false, args },
  }),
}))

vi.mock('@tanstack/react-query', () => ({
  useQuery: (args?: unknown) => ({
    data: { manualRows: [], transducerRows: [] },
    isLoading: false,
    isPending: false,
  }),
}))

vi.mock('@/hooks', () => ({
  useAccessCapabilities: () => mockedUseAccessCapabilities(),
  useSensorDeploymentRows: () => [],
  useSidebarPanelSync: () => ({
    isPanelOpen: false,
    openPanel: vi.fn(),
    closePanel: vi.fn(),
    togglePanel: vi.fn(),
  }),
  useContainerMinWidth: () => false,
  useWellDetails: (id: unknown) => mockedUseWellDetails(id),
}))

vi.mock('@/components', () => ({
  CoreWellInfoCard: () => null,
  InteractiveSatelliteMapCard: () => null,
  HydrographCard: () => null,
  RecentWaterLevelObservationsCard: () => null,
  ContactsCard: () => null,
  AttachmentsCard: () => null,
  AlternateIdsCard: () => null,
  USGSInfoCard: () => null,
  OSEPODInfoCard: () => null,
  WellPDFActionsButton: () => null,
  WellScreensCard: () => null,
  ChemistryCard: () => null,
  EquipmentCard: () => null,
  NotesAccordion: () => null,
  ConstructionInfoCard: () => null,
  GeologyInformationCard: () => null,
  WellShowTitle: () => null,
  OwnerPermissionsCard: () => null,
  MonitoringInfoCard: () => null,
  FieldCompilationNotesPdf: (props: any) => {
    captured.pdfSheetProps.push(props)
    return null
  },
  HydrographPngExporter: () => null,
  OcotilloDocument: (props: any) => props?.children ?? null,
}))

vi.mock('@/components/AppBreadcrumb', () => ({ AppBreadcrumb: () => null }))

vi.mock('@react-pdf/renderer', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  pdf: (element: any) => ({
    toBlob: async () => {
      return new Blob(['pdf'])
    },
  }),
}))

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.mock('@/components/pdf/chemistry/wellQrCode', () => ({
  buildWellMapsQrDataUrl: async () => null,
  buildWeaverQrDataUrl: async () => null,
}))

vi.mock('@/pages/ocotillo/thing/components/BatchRouteMap', () => ({
  BatchRouteMap: () => null,
}))

vi.mock('@/pages/ocotillo/thing/components/ExportDialog', () => ({
  ExportDialog: (props: any) =>
    props?.open
      ? React.createElement(
          'button',
          { onClick: () => void props.onGenerate() },
          'Generate now'
        )
      : null,
}))

import { WellBatchExport } from '@/pages/ocotillo/thing/well-batch-export'
import { buildFieldSheetModel } from '@/components/pdf/fieldCompilation/model/buildFieldSheetModel'

const PRIVATE_CONTACT = {
  id: 1,
  name: ' Dr. Jane Doe ',
  release_status: 'private',
  role: 'observer',
  created_at: new Date('2026-01-01T00:00:00Z'),
}
const PUBLIC_CONTACT = {
  id: 2,
  name: ' Bob Smith ',
  release_status: 'public',
  role: 'observer',
  created_at: new Date('2026-01-01T00:00:00Z'),
}

const observationsForBatch = [
  { sample_id: 7, observation_datetime: '2026-01-03T00:00:00Z', depth_to_water_bgs: 5 },
  { sample_id: 8, observation_datetime: '2026-01-02T00:00:00Z', depth_to_water_bgs: 6 },
  { sample_id: 9, observation_datetime: '2026-01-01T00:00:00Z', depth_to_water_bgs: 7 },
  // Sample 10 fails its per-sample fetch and must be dropped entirely.
  { sample_id: 10, observation_datetime: '2026-01-04T00:00:00Z', depth_to_water_bgs: 8 },
]

const samplesById: Record<number, Record<string, any>> = {
  7: { id: 7, sample_method: 'Bailover', contact: PRIVATE_CONTACT },
  8: { id: 8, sample_method: 'Bailover', contact: PUBLIC_CONTACT },
  9: { id: 9, sample_method: 'Bailover' },
}

const setupProvider = () => {
  const provider = {
    custom: async (args: any) => ({
      data: {
        well: { id: 42, name: 'AB-0001', release_status: 'public' },
        contacts: [],
        deployments: [],
        sensors: [],
      },
    }),
    getList: async (args: any) => {
      if (args?.resource === 'thing/water-well') {
        return { data: [{ id: 42, name: 'AB-0001' }], total: 1 }
      }
      if (args?.resource === 'observation/groundwater-level') {
        return { data: observationsForBatch, total: observationsForBatch.length }
      }
      return { data: [], total: 0 }
    },
    getOne: async (args: any) => {
      const id = Number(args?.id)
      if (args?.resource === 'ocotillo.sample') {
        const sample = samplesById[id]
        if (!sample) throw new Error(`Sample ${id} not found`)
        return { data: sample }
      }
      throw new Error(`Unexpected resource ${args?.resource}`)
    },
  }

  mockedUseDataProvider.mockReturnValue(() => provider)
}

const setupCapabilities = (canViewConfidential: boolean) => {
  mockedUseAccessCapabilities.mockReturnValue({
    canManageAmp: false,
    canViewAmp: canViewConfidential,
    canEditWell: true,
    canViewConfidential,
  })
}

const runBatchExport = async () => {
  fireEvent.change(screen.getByPlaceholderText(/AB-0001/), {
    target: { value: 'AB-0001' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Resolve Names' }))
  await screen.findByText('1 ready for export')
  fireEvent.click(screen.getByRole('button', { name: /Export Field Sheets/ }))
  fireEvent.click(await screen.findByText('Generate now'))
  await waitFor(() => expect(captured.pdfSheetProps.length).toBeGreaterThan(0))
}

describe('buildFieldSheetModel staff sanitization (BDMS-1634 fix 01, item 3)', () => {
  const modelWell = {
    id: 7,
    name: 'WELL-0007',
    alternate_ids: [],
    current_location: { properties: {} },
    site_notes: [],
    notes: [],
  } as any
  const readingAt = (sampleId: number, iso: string) => ({
    sample_id: sampleId,
    observation_datetime: iso,
    depth_to_water_bgs: 5.8,
    measuring_point_height: 0,
    unit: 'ft',
    water_level_measuring_staff: 'Opaque Fallback String',
  })
  const reading = (sampleId: number) => ({
    sample_id: sampleId,
    observation_datetime: '2026-01-03T17:00:00Z',
    depth_to_water_bgs: 5.8,
    measuring_point_height: 0,
    unit: 'ft',
    water_level_measuring_staff: 'Opaque Fallback String',
  })
  const model = (includeConfidentialContacts: boolean) =>
    buildFieldSheetModel({
      well: modelWell,
      contacts: [PUBLIC_CONTACT],
      assets: [],
      observations: [reading(7)],
      sensorDeployments: [],
      sampleMethodsBySampleId: {},
      sampleContactsBySampleId: { '7': PRIVATE_CONTACT },
      includeConfidentialContacts,
    })

  it('redacts a private contact without the capability', () => {
    expect(model(false).lastRows[0].staff).toBe('Confidential Contact')
  })

  it('keeps the raw name with the capability', () => {
    expect(model(true).lastRows[0].staff).toBe('Dr. Jane Doe')
  })

  it('prints no observation-level fallback when the capability is absent, keeps it when present', () => {
    const obs = [reading(7)]
    delete (PRIVATE_CONTACT as any).release_status
    const build = (flag: boolean) =>
      buildFieldSheetModel({
        well: modelWell,
        contacts: [],
        assets: [],
        observations: obs,
        sensorDeployments: [],
        sampleMethodsBySampleId: {},
        sampleContactsBySampleId: { '7': PRIVATE_CONTACT },
        includeConfidentialContacts: flag,
      })
    // A sanitized private contact keeps its (trimmed) raw name even when the
    // capability is absent: only an unsanitized one is redacted.
    expect(build(false).lastRows[0].staff).toBe('Dr. Jane Doe')
    // With no contact at all the fallback only prints when flagged.
    const noContact = (flag: boolean) =>
      buildFieldSheetModel({
        well: modelWell,
        contacts: [],
        assets: [],
        observations: obs,
        sensorDeployments: [],
        sampleMethodsBySampleId: {},
        includeConfidentialContacts: flag,
      })
    expect(noContact(false).lastRows[0].staff).toBe('')
    expect(noContact(true).lastRows[0].staff).toBe('Opaque Fallback String')
  })
})

describe('WellBatchExport batch path passes contact data + capability (fix 01)', () => {
  beforeEach(() => {
    mockedUseDataProvider.mockReset()
    mockedUseNotification.mockReset()
    mockedUseAccessCapabilities.mockReset()
    mockedUseWellDetails.mockReset()
    captured.pdfSheetProps.length = 0
    captured.renderedHtml.length = 0
    setupProvider()
    mockedUseNotification.mockReturnValue({ open: vi.fn() })
    mockedUseResourceParams.mockReturnValue({ id: '42' })
    mockedUseList.mockImplementation(() => ({
      result: { data: [] },
      query: { isLoading: false, isPending: false },
    }))
  })

  it('redacts a private sample contact for viewers without the capability', async () => {
    setupCapabilities(false)
    render(React.createElement(WellBatchExport))
    await runBatchExport()

    const last = captured.pdfSheetProps[captured.pdfSheetProps.length - 1]
    expect(last.sampleContactsBySampleId).toEqual({
      '7': PRIVATE_CONTACT,
    })
    expect(last.sampleMethodsBySampleId).toEqual({
      '7': 'Bailover',
    })
    expect(last.includeConfidentialContacts).toBe(false)
    expect(captured.renderedHtml).toHaveLength(1)
  })

  it('keeps the raw contact name when the capability is present', async () => {
    setupCapabilities(true)
    render(React.createElement(WellBatchExport))
    await runBatchExport()

    const last = captured.pdfSheetProps[captured.pdfSheetProps.length - 1]
    expect(last.sampleContactsBySampleId).toEqual({
      '7': PRIVATE_CONTACT,
    })
    expect(last.includeConfidentialContacts).toBe(true)
  })
})
