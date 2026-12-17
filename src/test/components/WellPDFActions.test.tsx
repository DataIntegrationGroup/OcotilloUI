// @vitest-environment jsdom
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { IContact, IWell } from '@/interfaces/ocotillo'
import { sanitizeContacts } from '@/utils/accessControl'

const mockedGo = vi.fn()
const mockedNotify = vi.fn()
const mockedDownloadChemistryReport = vi.fn()
const mockedFetchObservations = vi.fn()
const mockedFetchStandards = vi.fn()
const STANDARDS = new Map([
  ['Arsenic', { kind: 'MCL', limit: 0.01, unit: 'mg/L', source: 'EPA' }],
])
const mockedFetchWaterLevels = vi.fn()
const mockedFetchContinuous = vi.fn()
const mockedUseAccessCapabilities = vi.fn()
const mockedUseWellChemistryReport = vi.fn()
const mockedToBlob = vi.fn()
const mockedPdf = vi.fn()
const mockedGetOne = vi.fn()
// Full observation history (chart series / year span) and the well details
// (field events → printed rows) — both read through the compilation adapter.
const mockedGetList = vi.fn()
const mockedCustom = vi.fn()
const hydrographExport = { mode: 'ready' as 'ready' | 'silent' }
// Well details (field events) drive the sheet's rows and chart series; leave
// it undefined except where a test supplies them.
const fcnDetails = vi.hoisted(() => ({ events: undefined as unknown }))
vi.mock('@/hooks/useWellDetails', () => ({
  useWellDetails: () => ({
    data: fcnDetails.events ? { field_events: fcnDetails.events } : undefined,
  }),
}))

vi.mock('@refinedev/core', async () => {
  const actual =
    await vi.importActual<typeof import('@refinedev/core')>('@refinedev/core')

  return {
    ...actual,
    useGo: () => mockedGo,
    useNotification: () => ({ open: mockedNotify }),
    useDataProvider: () => () => ({
      getOne: mockedGetOne,
      getList: mockedGetList,
      custom: mockedCustom,
    }),
  }
})

vi.mock('react-router', () => ({ useParams: () => ({ id: '7834' }) }))

vi.mock('@react-pdf/renderer', () => ({
  pdf: (element: unknown) => {
    mockedPdf(element)
    return { toBlob: mockedToBlob }
  },
}))

vi.mock('@/components', () => ({
  WellPDF: () => null,
  FieldSheetDocument: () => null,
}))

// Offscreen chart stand-in (driven by hydrographPdf.useHydrographPdf): 'ready'
// signals completion with a PNG, 'silent' never completes.
vi.mock('@/components/HydrographPngExporter', async () => {
  const { useEffect } = await vi.importActual<typeof import('react')>('react')
  return {
    HydrographPngExporter: ({
      onPngReady,
    }: {
      onPngReady: (png: string) => void
    }) => {
      useEffect(() => {
        if (hydrographExport.mode === 'ready')
          onPngReady('data:image/png;base64,HYD')
        // once per mounted job, like the real `finished` signal
      }, [])
      return null
    },
  }
})

vi.mock('@/components/pdf/chemistry', () => ({
  downloadWaterMonitoringReport: (args: unknown) =>
    mockedDownloadChemistryReport(args),
  // The component reads the default sections to decide whether the logger
  // summary is worth fetching, so the mock has to carry them.
  CHEMISTRY_REPORT_DEFAULT_SECTIONS: {
    waterLevels: false,
    continuousMonitoring: false,
  },
}))

// The field sheet's QRs (page-1 maps, page-2 well) are encoded before pdf(); stub the encoder so the
// download path stays on the same tick as before (no real qrcode/canvas work).
vi.mock('@/components/pdf/chemistry/wellQrCode', () => ({
  buildWeaverQrDataUrl: async () => null,
  // page-1 Google Maps QR (same stub contract as the page-2 one)
  buildWellMapsQrDataUrl: async () => null,
}))

vi.mock('@/hooks', () => ({
  useAccessCapabilities: () => mockedUseAccessCapabilities(),
  useWellWaterMonitoringReport: (args: unknown) => mockedUseWellChemistryReport(args),
}))

// The report-type select stands in for the Radix one: this exercises the
// button group's wiring, not the primitive's open/close behavior.
vi.mock('@/components/ui/select', () => ({
  Select: ({
    value,
    onValueChange,
    children,
  }: {
    value: string
    onValueChange: (value: string) => void
    children: React.ReactNode
  }) => (
    <select
      aria-label="Report type"
      value={value}
      onChange={(event) => onValueChange(event.target.value)}
    >
      {children}
    </select>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: React.ReactNode }) => (
    <>{children}</>
  ),
  SelectItem: ({
    value,
    disabled,
    children,
  }: {
    value: string
    disabled?: boolean
    children: React.ReactNode
  }) => (
    <option value={value} disabled={disabled}>
      {children}
    </option>
  ),
}))

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { WellPDFActionsButton } from '@/components/Button/WellPDFActions'
import { HYDROGRAPH_PDF_TIMEOUT_MS } from '@/components/pdf/fieldCompilation/hydrographPdf'
import { TooltipProvider } from '@/components/ui/tooltip'

const withQueryClient = (ui: React.ReactElement) => (
  <QueryClientProvider
    client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
  >
    {ui}
  </QueryClientProvider>
)

const well = { id: 7834, name: 'SA-0231' } as IWell

const renderGroup = () =>
  render(
    withQueryClient(
      <TooltipProvider>
        <WellPDFActionsButton
          isPreviewLoading={false}
          isDownloadLoading={false}
          well={well}
          observations={[]}
          assets={[]}
          contacts={[]}
        />
      </TooltipProvider>
    )
  )

const reportTypeSelect = () => screen.getByLabelText('Report type')
const previewButton = () => screen.getByRole('button', { name: /preview pdf/i })
const downloadButton = () => screen.getByRole('button', { name: /^download/i })

const selectChemistryReport = () =>
  fireEvent.change(reportTypeSelect(), {
    target: { value: 'chemistry-report' },
  })

describe('WellPDFActionsButton report type select', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    URL.createObjectURL = vi.fn(() => 'blob:pdf')
    URL.revokeObjectURL = vi.fn()
    mockedToBlob.mockResolvedValue(new Blob())
    mockedGetList.mockResolvedValue({ data: [], total: 0 })
    // No details yet: the sheet falls back to the rows the page passed in.
    mockedCustom.mockResolvedValue({ data: undefined })
    mockedDownloadChemistryReport.mockResolvedValue(
      'water-monitoring-report-SA-0231-2024.pdf'
    )
    mockedFetchObservations.mockResolvedValue([{ id: 'maj-1' }])
    mockedFetchStandards.mockResolvedValue(STANDARDS)
    mockedFetchWaterLevels.mockResolvedValue([
      { key: '1', measuredOn: '2024-05-15T00:00:00Z', depthToWaterFt: 9.4 },
    ])
    mockedFetchContinuous.mockResolvedValue({ recordsInYear: 1107 })
    mockedUseAccessCapabilities.mockReturnValue({
      isLoading: false,
      canManageAmp: true,
      canViewConfidential: true,
      canViewAmp: true,
      canEditAmp: true,
    })
    mockedUseWellChemistryReport.mockReturnValue({
      reportYear: 2024,
      latestSampledYear: 2024,
      hasChemistry: true,
      isLoading: false,
      fetchObservations: mockedFetchObservations,
      fetchStandards: mockedFetchStandards,
      fetchWaterLevels: mockedFetchWaterLevels,
      fetchContinuous: mockedFetchContinuous,
    })
  })

  it('offers a field sheet and a chemistry report, defaulting to the field sheet', () => {
    renderGroup()

    const options = within(reportTypeSelect()).getAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      'Field sheet',
      'Water Monitoring Report',
    ])
    expect(reportTypeSelect()).toHaveValue('field-sheet')
  })

  it('withholds the chemistry report from users who cannot edit', () => {
    mockedUseAccessCapabilities.mockReturnValue({
      isLoading: false,
      canManageAmp: false,
      canViewConfidential: false,
      canViewAmp: true,
      canEditAmp: false,
    })

    renderGroup()

    const options = within(reportTypeSelect()).getAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual(['Field sheet'])
    // Nothing was asked of the chemistry endpoint on a well that cannot offer
    // the report.
    expect(mockedUseWellChemistryReport).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: false })
    )
  })

  // BDMS-1552: an AMP.Editor was offered the chemistry report but both
  // actions stayed greyed out, since they were gated on AMP.Admin.
  it('lets an editor without admin preview and download either report', () => {
    mockedUseAccessCapabilities.mockReturnValue({
      isLoading: false,
      canManageAmp: false,
      canViewConfidential: true,
      canViewAmp: true,
      canEditAmp: true,
    })

    renderGroup()

    expect(previewButton()).toBeEnabled()
    expect(downloadButton()).toBeEnabled()

    selectChemistryReport()

    expect(reportTypeSelect()).toHaveValue('chemistry-report')
    expect(previewButton()).toBeEnabled()
    expect(downloadButton()).toBeEnabled()
  })

  // BDMS-1636 (ruling F): the field-sheet download and preview are no longer
  // AMP-edit gated; a viewer can preview and download but cannot produce the
  // chemistry report.
  it('lets a viewer preview and download the field sheet, not produce chemistry', () => {
    mockedUseAccessCapabilities.mockReturnValue({
      isLoading: false,
      canManageAmp: false,
      canViewConfidential: false,
      canViewAmp: true,
      canEditAmp: false,
    })

    renderGroup()

    expect(previewButton()).toBeEnabled()
    expect(downloadButton()).toBeEnabled()

    // Chemistry report option should not appear for non-editors.
    const options = within(reportTypeSelect()).getAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual(['Field sheet'])
  })

  describe('field-sheet download permissions (BDMS-1636)', () => {
    const VIEWER = {
      isLoading: false,
      canManageAmp: false,
      canViewAmp: true,
      canEditAmp: false,
      canViewConfidential: false,
    }
    const EDITOR = {
      isLoading: false,
      canManageAmp: false,
      canViewAmp: true,
      canEditAmp: true,
      canViewConfidential: true,
    }
    const NO_ACCESS = {
      isLoading: false,
      canManageAmp: false,
      canViewAmp: false,
      canEditAmp: false,
      canViewConfidential: false,
    }
    const sheetProps = () =>
      (mockedPdf.mock.calls.at(-1)?.[0] as { props: Record<string, unknown> })
        .props
    const download = async () => {
      await act(async () => {
        fireEvent.click(downloadButton())
      })
    }

    it('viewer without AMP edit: downloads the 1-page sheet (owner sheet off by default), confidential contacts withheld', async () => {
      mockedUseAccessCapabilities.mockReturnValue(VIEWER)
      renderGroup()
      expect(downloadButton()).toBeEnabled()
      await download()
      await waitFor(() => expect(mockedToBlob).toHaveBeenCalledTimes(1))
      expect(sheetProps().includeOwnerPage).toBe(false)
      expect(sheetProps().includeConfidentialContacts).toBe(false)
    })

    it('editor: downloads with confidential contacts included', async () => {
      mockedUseAccessCapabilities.mockReturnValue(EDITOR)
      renderGroup()
      expect(previewButton()).toBeEnabled()
      await download()
      await waitFor(() => expect(mockedToBlob).toHaveBeenCalledTimes(1))
      expect(sheetProps().includeOwnerPage).toBe(false)
      expect(sheetProps().includeConfidentialContacts).toBe(true)
    })

    it('unauthorized (no AMP view role): both actions disabled and nothing is generated', async () => {
      mockedUseAccessCapabilities.mockReturnValue(NO_ACCESS)
      renderGroup()
      expect(previewButton()).toBeDisabled()
      expect(downloadButton()).toBeDisabled()
      await download()
      expect(mockedPdf).not.toHaveBeenCalled()
      expect(mockedToBlob).not.toHaveBeenCalled()
    })

    it('confidential contact on the well: a viewer gets it masked, an editor gets it as stored', async () => {
      const confidential = {
        id: 9,
        name: 'Private Owner',
        role: 'Owner',
        release_status: 'private',
        // Methods carry their own release status (sanitizeContactMethods).
        phones: [
          {
            phone_number: '5050000777',
            phone_type: 'Primary',
            release_status: 'private',
          },
        ],
        emails: [{ email: 'owner@example.com', release_status: 'private' }],
      } as unknown as IContact
      const renderWith = () =>
        render(
          withQueryClient(
            <TooltipProvider>
              <WellPDFActionsButton
                isPreviewLoading={false}
                isDownloadLoading={false}
                well={well}
                observations={[]}
                assets={[]}
                contacts={[confidential]}
              />
            </TooltipProvider>
          )
        )

      mockedUseAccessCapabilities.mockReturnValue(VIEWER)
      const { unmount } = renderWith()
      await download()
      await waitFor(() => expect(mockedToBlob).toHaveBeenCalledTimes(1))
      // The sheet sanitizes with this flag (buildFieldSheetModel -> sanitizeContacts).
      expect(sheetProps().includeConfidentialContacts).toBe(false)
      const [masked] = sanitizeContacts(
        sheetProps().contacts as IContact[],
        false
      )
      expect(masked.name).toBe('Confidential Contact')
      expect(JSON.stringify(masked)).not.toContain('Private Owner')
      expect(JSON.stringify(masked)).not.toContain('owner@example.com')
      expect(JSON.stringify(masked)).not.toContain('5050000777')
      unmount()

      mockedUseAccessCapabilities.mockReturnValue(EDITOR)
      renderWith()
      await download()
      await waitFor(() => expect(mockedToBlob).toHaveBeenCalledTimes(2))
      expect(sheetProps().includeConfidentialContacts).toBe(true)
      const [kept] = sanitizeContacts(sheetProps().contacts as IContact[], true)
      expect(kept.name).toBe('Private Owner')
    })
  })

  it('generates the field sheet while it is the selected type', async () => {
    renderGroup()

    await act(async () => {
      fireEvent.click(downloadButton())
    })

    expect(mockedToBlob).toHaveBeenCalledTimes(1)
    expect(mockedDownloadChemistryReport).not.toHaveBeenCalled()
  })

  it('generates the chemistry report once it is selected', async () => {
    renderGroup()
    selectChemistryReport()

    await act(async () => {
      fireEvent.click(downloadButton())
    })

    await waitFor(() =>
      expect(mockedDownloadChemistryReport).toHaveBeenCalledTimes(1)
    )
    // The chemistry is the well's whole record, so the year is not passed to
    // it -- only to the water level fetchers below.
    expect(mockedFetchObservations).toHaveBeenCalledWith()
    expect(mockedDownloadChemistryReport.mock.calls[0][0]).toMatchObject({
      well,
      year: 2024,
      observations: [{ id: 'maj-1' }],
      // Compared against the API's limits, not a table in the client.
      standards: STANDARDS,
    })
    // Neither water level section is fetched: both are off in the report's
    // default sections, which is what the well page generates with, so their
    // requests would buy nothing. The exporter, where either can be switched
    // back on, fetches its own.
    expect(mockedFetchWaterLevels).not.toHaveBeenCalled()
    expect(mockedDownloadChemistryReport.mock.calls[0][0].waterLevels).toEqual(
      []
    )
    expect(mockedFetchContinuous).not.toHaveBeenCalled()
    expect(mockedDownloadChemistryReport.mock.calls[0][0].continuous).toBeNull()
    expect(mockedToBlob).not.toHaveBeenCalled()
  })

  it('previews whichever report is selected', () => {
    renderGroup()

    fireEvent.click(previewButton())
    expect(mockedGo).toHaveBeenCalledWith({
      to: '/ocotillo/well/pdf-preview/7834',
      type: 'push',
    })

    selectChemistryReport()
    fireEvent.click(previewButton())
    expect(mockedGo).toHaveBeenLastCalledWith({
      to: '/ocotillo/chemistry-report',
      query: { thing_id: '7834', year: 2024 },
      type: 'push',
    })
  })

  it('greys out the chemistry report on a well with no chemistry', async () => {
    // Nothing on file means nothing to report, so the option says why it is
    // unavailable rather than producing an empty PDF.
    mockedUseWellChemistryReport.mockReturnValue({
      reportYear: 2026,
      latestSampledYear: null,
      hasChemistry: false,
      isLoading: false,
      fetchObservations: mockedFetchObservations,
      fetchStandards: mockedFetchStandards,
      fetchWaterLevels: mockedFetchWaterLevels,
      fetchContinuous: mockedFetchContinuous,
    })
    mockedFetchObservations.mockResolvedValue([])

    renderGroup()

    const [, chemistryOption] = within(reportTypeSelect()).getAllByRole(
      'option'
    )
    expect(chemistryOption).toBeDisabled()
    expect(chemistryOption).toHaveTextContent(
      'Water Monitoring Report — no chemistry data'
    )

    // Selecting it anyway falls back rather than acting on a report that is
    // not on offer.
    selectChemistryReport()
    expect(reportTypeSelect()).toHaveValue('field-sheet')

    await act(async () => {
      fireEvent.click(downloadButton())
    })

    expect(mockedDownloadChemistryReport).not.toHaveBeenCalled()
    expect(mockedToBlob).toHaveBeenCalledTimes(1)
  })

  it('leaves the chemistry report selectable while the lookup is in flight', () => {
    // Greying out on a pending lookup would flicker; the actions already wait.
    mockedUseWellChemistryReport.mockReturnValue({
      reportYear: 2026,
      latestSampledYear: null,
      hasChemistry: false,
      isLoading: true,
      fetchObservations: mockedFetchObservations,
      fetchStandards: mockedFetchStandards,
      fetchWaterLevels: mockedFetchWaterLevels,
      fetchContinuous: mockedFetchContinuous,
    })

    renderGroup()

    const [, chemistryOption] = within(reportTypeSelect()).getAllByRole(
      'option'
    )
    expect(chemistryOption).toBeEnabled()
    expect(chemistryOption).toHaveTextContent('Water Monitoring Report')
  })

  it('holds the actions back only while the reporting year is unknown', () => {
    mockedUseWellChemistryReport.mockReturnValue({
      reportYear: 2026,
      latestSampledYear: null,
      hasChemistry: false,
      isLoading: true,
      fetchObservations: mockedFetchObservations,
      fetchStandards: mockedFetchStandards,
      fetchWaterLevels: mockedFetchWaterLevels,
      fetchContinuous: mockedFetchContinuous,
    })

    renderGroup()

    // The field sheet does not wait on chemistry.
    expect(previewButton()).toBeEnabled()
    expect(downloadButton()).toBeEnabled()

    selectChemistryReport()

    expect(previewButton()).toBeDisabled()
    expect(downloadButton()).toBeDisabled()
  })

  describe('field-sheet download carries real data', () => {
    const readings = [
      {
        observation_datetime: '2026-10-21T17:00:00Z',
        value: 41.62,
        depth_to_water_bgs: 39.52,
        measuring_point_height: 2.1,
        sample_id: 102,
      },
      {
        observation_datetime: '2026-04-14T17:00:00Z',
        value: 41.28,
        depth_to_water_bgs: 39.18,
        measuring_point_height: 2.1,
        sample_id: 101,
      },
    ]
    const samples: Record<number, object> = {
      101: { sample_method: 'Steel tape', contact: { name: 'Jordan Tate' } },
      102: { sample_method: 'Electric tape', contact: { name: 'Ethan Mamer' } },
    }

    const renderWithReadings = () =>
      render(
        withQueryClient(
          <TooltipProvider>
            <WellPDFActionsButton
              isPreviewLoading={false}
              isDownloadLoading={false}
              well={well}
              observations={readings as any}
              assets={[]}
              contacts={[]}
            />
          </TooltipProvider>
        )
      )

    const lastPdfProps = () =>
      (mockedPdf.mock.calls.at(-1)?.[0] as { props: any }).props

    const fieldEvent = (id: number, reading: (typeof readings)[number]) => ({
      id,
      event_date: reading.observation_datetime,
      field_activities: [
        {
          id,
          samples: [
            {
              id: reading.sample_id,
              sample_date: reading.observation_datetime,
              observations: [{ ...reading, sample_id: reading.sample_id }],
            },
          ],
        },
      ],
    })

    beforeEach(() => {
      hydrographExport.mode = 'ready'
      mockedPdf.mockClear()
      mockedGetOne.mockReset()
      mockedGetOne.mockImplementation(async ({ id }: { id: number }) => ({
        data: samples[id],
      }))
      // The sheet's rows and chart series come from the well's field events;
      // no details means no chart (the caller still prints the passed rows).
      fcnDetails.events = [
        fieldEvent(1, readings[0]),
        fieldEvent(2, readings[1]),
      ]
      mockedGetList.mockResolvedValue({
        data: readings,
        total: readings.length,
      })
    })

    afterEach(() => {
      fcnDetails.events = undefined
    })

    it('passes non-empty sample maps and the exported hydrograph to the sheet', async () => {
      renderWithReadings()
      await act(async () => {
        fireEvent.click(downloadButton())
      })
      await waitFor(() => expect(mockedToBlob).toHaveBeenCalled())

      expect(mockedGetOne).toHaveBeenCalledWith({
        resource: 'ocotillo.sample',
        id: 102,
      })
      const props = lastPdfProps()
      expect(props.sampleMethodsBySampleId).toEqual({
        101: 'Steel tape',
        102: 'Electric tape',
      })
      expect(props.staffBySampleId).toEqual({
        101: 'Jordan Tate',
        102: 'Ethan Mamer',
      })
      expect(props.hydrographImage).toBe('data:image/png;base64,HYD')
    })

    it('still downloads, without a hydrograph, when the chart never completes (backstop timeout)', async () => {
      hydrographExport.mode = 'silent'
      vi.useFakeTimers()
      try {
        renderWithReadings()
        await act(async () => {
          fireEvent.click(downloadButton())
        })
        await act(async () => {
          await vi.advanceTimersByTimeAsync(HYDROGRAPH_PDF_TIMEOUT_MS)
        })
        expect(mockedToBlob).toHaveBeenCalled()
        expect(lastPdfProps().hydrographImage).toBeNull()
        expect(lastPdfProps().staffBySampleId).toEqual({
          101: 'Jordan Tate',
          102: 'Ethan Mamer',
        })
      } finally {
        vi.useRealTimers()
      }
    })

    it('still downloads with blank Method / Staff when the sample lookup fails', async () => {
      mockedGetOne.mockRejectedValue(new Error('offline'))
      renderWithReadings()
      await act(async () => {
        fireEvent.click(downloadButton())
      })
      await waitFor(() => expect(mockedToBlob).toHaveBeenCalled())
      expect(lastPdfProps().sampleMethodsBySampleId).toEqual({})
      expect(lastPdfProps().staffBySampleId).toEqual({})
    })
  })
})
