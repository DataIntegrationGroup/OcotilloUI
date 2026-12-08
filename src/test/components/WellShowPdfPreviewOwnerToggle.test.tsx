// @vitest-environment jsdom
// Regression test for the owner-sheet default and toggle wiring on the well
// PDF preview page (BDMS-1636). Fails if the preview starts with includeOwnerPage
// true, or if toggling the Report rail chip stops propagating to the viewer
// document and the download button.
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

const pdfProps: any[] = []
const downloadProps: any[] = []

const mockedGetOne = vi.fn(async ({ id }: { id: number }) => ({
  data: {
    101: { sample_method: 'Steel tape', contact: { name: 'Jordan Tate' } },
    102: { sample_method: 'Electric tape', contact: { name: 'Ethan Mamer' } },
  }[id],
}))

const well = {
  id: 217,
  name: 'WL-0217',
  current_location: { geometry: { coordinates: [-102.59333, 34.30155, 0] } },
}
const chartSeries = [
  {
    id: 217,
    name: 'WL-0217',
    style: 'scatter',
    data: [{ phenomenonTime: '2018-04-17T17:00:00Z', result: 37.9 }],
  },
]
const observations = [
  { observation_datetime: '2026-10-21T17:00:00Z', value: 41.62, depth_to_water_bgs: 39.52, sample_id: 102 },
  { observation_datetime: '2026-04-14T17:00:00Z', value: 41.28, depth_to_water_bgs: 39.18, sample_id: 101 },
]

vi.mock('@refinedev/core', () => ({
  useDataProvider: () => () => ({ getOne: mockedGetOne }),
}))
vi.mock('@refinedev/mui', () => ({
  Show: ({ children, headerButtons }: { children: React.ReactNode; headerButtons?: () => React.ReactNode }) => (
    <div>
      {headerButtons?.()}
      {children}
    </div>
  ),
}))
vi.mock('react-router', () => ({ useParams: () => ({ id: '217' }) }))
vi.mock('@react-pdf/renderer', () => ({
  PDFViewer: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))
vi.mock('@/components/pdf/chemistry/wellQrCode', () => ({
  buildWeaverQrDataUrl: async () => null,
  buildGoogleMapsQrDataUrl: async () => null,
}))
vi.mock('@/config', () => ({ PDF_DEFAULT_VALUES: {} }))
// NOTE: ReportRail is deliberately NOT mocked - the real chip under test.
vi.mock('@/components/OcotilloPageHeader', () => ({
  ocotilloCardHeaderProps: {},
  OcotilloHeaderButtons: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))
vi.mock('@/hooks', () => ({
  useAccessCapabilities: () => ({ canEditAmp: true, canViewConfidential: true }),
  useWellPdfData: () => ({
    well,
    observations,
    assets: [],
    contacts: [],
    sensorDeployments: [],
    chartSeries,
    yearSpan: '2018\u20132026',
    isLoading: false,
    progress: 100,
  }),
}))
vi.mock('@/components', () => {
  return {
    FieldSheetDocument: (props: any) => {
      pdfProps.push(props)
      return null
    },
    WellPDFDownloadButton: (props: any) => {
      downloadProps.push(props)
      return null
    },
    WellShowTitle: () => null,
  }
})

vi.mock('@/components/HydrographPngExporter', async () => {
  const { useEffect } = await vi.importActual<typeof import('react')>('react')
  return {
    HydrographPngExporter: ({ onPngReady }: { onPngReady: (png: string) => void }) => {
      useEffect(() => {
        onPngReady('data:image/png;base64,HYD')
      }, [])
      return null
    },
  }
})

import { WellShowPdfPreview } from '@/pages/ocotillo/thing/well-show-pdf-preview'

const lastOf = (list: any[]) => list.at(-1)

describe('WellShowPdfPreview Owner Sheet toggle', () => {
  it('defaults to Off and propagates the toggle to viewer and download', async () => {
    const user = userEvent.setup()
    render(<WellShowPdfPreview />)

    const chip = await screen.findByLabelText('Toggle owner sheet')
    // Requirement: the preview must start without the owner page.
    expect(chip).toHaveTextContent('Off')
    expect(chip).toHaveAttribute('aria-pressed', 'false')
    await waitFor(() => {
      expect(pdfProps.length).toBeGreaterThan(0)
      expect(downloadProps.length).toBeGreaterThan(0)
    })
    expect(lastOf(pdfProps).includeOwnerPage).toBe(false)
    expect(lastOf(downloadProps).includeOwnerPage).toBe(false)

    // Toggling On must add the owner page to both documents.
    await user.click(chip)
    await waitFor(() => {
      expect(lastOf(pdfProps).includeOwnerPage).toBe(true)
      expect(lastOf(downloadProps).includeOwnerPage).toBe(true)
    })
    expect(chip).toHaveTextContent('On')
    expect(chip).toHaveAttribute('aria-pressed', 'true')

    // Toggling Off must remove it again.
    await user.click(chip)
    await waitFor(() => {
      expect(lastOf(pdfProps).includeOwnerPage).toBe(false)
      expect(lastOf(downloadProps).includeOwnerPage).toBe(false)
    })
  })
})
