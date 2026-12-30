import { describe, expect, it } from 'vitest'
import { buildFieldSheetHtmlDocuments } from '@/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument'
import type { IHydrographDatasource } from '@/interfaces/st2'
import type { IWell } from '@/interfaces/ocotillo'

const well = {
  id: 42,
  name: 'AB-0001',
  thing_type: 'water-well',
  release_status: 'public',
  current_location: { properties: {} },
  site_notes: [],
  notes: [],
} as unknown as IWell

const chartSeries: IHydrographDatasource[] = [
  {
    id: 42,
    name: 'AB-0001',
    style: 'scatter',
    data: [
      { phenomenonTime: new Date('2026-01-01T00:00:00Z'), result: 5.2 },
      { phenomenonTime: new Date('2026-06-01T00:00:00Z'), result: 4.8 },
    ],
  },
]

const argsFor = (chartSeries?: IHydrographDatasource[]) => ({
  well,
  contacts: [],
  assets: [],
  observations: [],
  sensorDeployments: [],
  sampleMethodsBySampleId: {},
  sampleContactsBySampleId: {},
  includeConfidentialContacts: true,
  standalone: false,
  includeOwnerPage: true,
  chartSeries,
})

describe('batch owner-page hydrograph args (BDMS-1636 F2)', () => {
  it('renders the hydrograph SVG and no placeholder when a chart series is passed', () => {
    const html = buildFieldSheetHtmlDocuments([argsFor(chartSeries) as never])
    expect(html).toContain('<svg')
    expect(html).not.toContain('Hydrograph unavailable')
  })

  it('keeps the placeholder for a well with no water-level data', () => {
    const html = buildFieldSheetHtmlDocuments([argsFor([]) as never])
    expect(html).toContain('Hydrograph unavailable')
  })
})
