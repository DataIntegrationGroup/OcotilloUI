import { createElement } from 'react'
import { Document, pdf } from '@react-pdf/renderer'
import { describe, expect, it, vi } from 'vitest'
import fixture12 from '../fcn/fixtures/12-batch-three-mixed.json'
import fixture05 from '../fcn/fixtures/05-no-hydrograph.json'
import fixture16 from '../fcn/fixtures/16-mockup-p2.json'
import { FieldCompilationNotesPdf } from '@/components/pdf/FieldCompilationNotesPdf'
import { FieldSheetDocument, pagesFor } from '@/components/pdf/fieldCompilation/FieldSheetDocument'
import { buildWeaverQrDataUrl } from '@/components/pdf/chemistry/wellQrCode'
import type { IContact, IWell } from '@/interfaces/ocotillo'
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'

const extractPdfText = async (pdfBlob: Blob) => {
  const data = new Uint8Array(await pdfBlob.arrayBuffer())
  const document = await pdfjsLib.getDocument({ data }).promise
  const pages: string[] = []
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
    const page = await document.getPage(pageNumber)
    const textContent = await page.getTextContent()
    pages.push(textContent.items.map((item: any) => item.str).join(''))
  }
  return { pageCount: document.numPages, pages }
}

const makeWell = (): IWell =>
  ({
    id: 1,
    name: 'WL-0217',
    thing_type: 'water-well',
    location_id: 1,
    created_at: '2026-01-01T00:00:00Z',
    release_status: 'public',
    well_depth: 312,
    measuring_point_height: 2.1,
    well_depth_unit: 'ft',
    measuring_point_height_unit: 'ft',
    alternate_ids: [
      {
        id: 10,
        created_at: '2026-01-01T00:00:00Z',
        release_status: 'public',
        alternate_id: 'Mesa Redonda Ranch Well 2',
        alternate_organization: 'NMBGMR',
        relation: 'same_as',
      },
      {
        id: 11,
        created_at: '2026-01-01T00:00:00Z',
        release_status: 'public',
        alternate_id: 'G-04218-POD1',
        alternate_organization: 'NMOSE',
        relation: 'OSEPOD',
      },
    ],
    current_location: { properties: { utm_coordinates: { easting: 123456, northing: 654321 }, notes: [] } },
    site_notes: [],
    notes: [],
    measuring_notes: [],
    measuring_point_description: 'Top of casing',
  }) as unknown as IWell

const staffContact = (over: Partial<IContact> = {}): IContact =>
  ({
    id: 2,
    name: 'Ethan Mamer',
    contact_type: 'Staff',
    created_at: new Date('2026-01-01T00:00:00Z'),
    release_status: 'public',
    role: 'Field Technician',
    phones: [
      {
        id: 3,
        created_at: new Date('2026-01-01T00:00:00Z'),
        release_status: 'public',
        contact_id: 2,
        phone_number: '5755550148',
        phone_type: 'Mobile',
      },
    ],
    emails: [{ id: 4, created_at: new Date('2026-01-01T00:00:00Z'), release_status: 'public', contact_id: 2, email: 'ethan.mamer@nmt.edu' }],
    ...over,
  }) as unknown as IContact

const readings = [
  { observation_datetime: '2025-03-11T17:00:00Z', depth_to_water_bgs: 30.85 },
  { observation_datetime: '2023-11-28T17:00:00Z', depth_to_water_bgs: 30.22 },
  { observation_datetime: '2023-06-13T17:00:00Z', depth_to_water_bgs: 29.47 },
  { observation_datetime: '2022-03-17T17:00:00Z', depth_to_water_bgs: 29.92 },
  { observation_datetime: '2021-04-13T17:00:00Z', depth_to_water_bgs: 31.36 },
  { observation_datetime: '2021-03-04T17:00:00Z', depth_to_water_bgs: 30.24 },
]

const renderOwner = async (options: Record<string, any> = {}) => {
  const blob = await pdf(
    createElement(FieldCompilationNotesPdf, {
      well: makeWell(),
      contacts: [],
      assets: [],
      observations: readings as any[],
      sensorDeployments: [],
      sampleMethodsBySampleId: {},
      yearSpan: '2021\u20132026',
      includeConfidentialContacts: true,
      ...options,
    }) as any
  ).toBlob()
  return extractPdfText(blob)
}

describe('pagesFor page policy', () => {
  it('owner page inclusion never depends on standalone', () => {
    expect(pagesFor({ standalone: false })).toEqual(['field-sheet', 'owner'])
    expect(pagesFor({ standalone: true, includeOwnerPage: true })).toEqual(['field-sheet', 'owner'])
    expect(pagesFor({ standalone: false, includeOwnerPage: true })).toEqual(['field-sheet', 'owner'])
    expect(pagesFor({ standalone: true, includeOwnerPage: false })).toEqual(['field-sheet'])
    expect(pagesFor({ standalone: false, includeOwnerPage: false })).toEqual(['field-sheet'])
  })

  it.each([
    ['standalone + owner on', true, true, 2],
    ['embedded + owner on', false, true, 2],
    ['standalone + owner off', true, false, 1],
    ['embedded + owner off', false, false, 1],
  ] as const)('renders %s with the right page count', async (_label, standalone, includeOwnerPage, expected) => {
    const tree = createElement(FieldSheetDocument, {
      well: makeWell(),
      contacts: [],
      assets: [],
      observations: readings as any[],
      sensorDeployments: [],
      sampleMethodsBySampleId: {},
      standalone,
      includeOwnerPage,
      includeConfidentialContacts: true,
    })
    const root = standalone ? (tree as any) : createElement(Document, null, tree as any)
    const blob = await pdf(root).toBlob()
    const { pageCount } = await extractPdfText(blob)
    expect(pageCount).toBe(expected)
  })

  it('batch stays one page per sheet when the caller passes includeOwnerPage=false', async () => {
    const blob = await pdf(
      createElement(
        Document,
        null,
        ...fixture12.batch.map((bundle: any) =>
          createElement(FieldCompilationNotesPdf, {
            well: bundle.well,
            contacts: bundle.contacts,
            assets: bundle.assets,
            observations: bundle.observations,
            sensorDeployments: bundle.sensorDeployments,
            sampleMethodsBySampleId: bundle.sampleMethodsBySampleId ?? {},
            includeOwnerPage: false,
            standalone: false,
          }) as any
        )
      ) as any
    ).toBlob()
    const { pageCount } = await extractPdfText(blob)
    expect(pageCount).toBe(3)
  })
})

describe('Owner page (page 2)', () => {
  it('prints the owner labels and model-driven values', async () => {
    const { pageCount, pages } = await renderOwner({ qrDataUrl: await buildWeaverQrDataUrl('WL-0217') })
    expect(pageCount).toBe(2)
    const p2 = pages[1]
    expect(p2).toContain('Your Well:')
    expect(p2).toContain('Mesa Redonda Ranch Well 2')
    expect(p2).toContain('Healy Collaborative Groundwater Monitoring Network')
    expect(p2).toContain('Site Name')
    expect(p2).toContain('Well Depth')
    expect(p2).toContain('312.00 ft')
    expect(p2).toContain('MP Height')
    expect(p2).toContain('2.10 ft')
    expect(p2).toContain('Point ID')
    expect(p2).toContain('WL-0217')
    expect(p2).toContain('OSEPOD ID')
    expect(p2).toContain('G-04218-POD1')
    expect(p2).toContain('Depth to Water \u00b7 2021\u20132026')
    expect(p2).toContain("Today's Measurement")
    expect(p2).toContain('Last recorded: 30.85 ft (03/11/2025)')
    expect(p2).toContain('Your water level measured on this visit:')
    expect(p2).toContain('Date:')
    expect(p2).toContain('Depth to water:')
    expect(p2).toContain('See your well data online')
    expect(p2).toContain('weaver.newmexicowaterdata.org/location/WL-0217')
  })

  it('readings table has no MP column and uses the three owner columns', async () => {
    const { pages } = await renderOwner({})
    const p2 = pages[1].replace(/\s+/g, ' ')
    expect(p2).toContain('DEPTH TO WATER BELOW GROUND SURFACE (FT)')
    expect(p2).toContain('LEVEL STATUS')
    // MP Height appears exactly once on the page: the info band key.
    const mpCount = p2.split('MP Height').length - 1
    expect(mpCount).toBe(1)
    expect(p2).toContain('30.85')
    expect(p2).toContain('Each date is one visit by a hydrographer.')
  })

  it('Footer A prints question/org/email and the conditional Measured-by line, never a phone or staff email', async () => {
    const { pages } = await renderOwner({ fieldStaffContact: staffContact() })
    const p2 = pages[1]
    expect(p2).toContain('For questions?')
    expect(p2).toContain('New Mexico Bureau of Geology & Mineral Resources')
    expect(p2.replace(/\s+/g, ' ')).toContain('Measured by Ethan Mamer')
    expect(p2).toContain('For questions email us at nmbg-waterlevels@nmt.edu')
    expect(p2).not.toContain('(575) 555-0148')
    expect(p2).not.toContain('555-0199')
    expect(p2).not.toContain('ethan.mamer@nmt.edu')
  })

  it('Footer A degrades to question/org/email when field staff is absent', async () => {
    const { pages } = await renderOwner({})
    const p2 = pages[1]
    expect(p2).toContain('For questions?')
    expect(p2).toContain('New Mexico Bureau of Geology & Mineral Resources')
    expect(p2).toContain('For questions email us at nmbg-waterlevels@nmt.edu')
    expect(p2.replace(/\s+/g, ' ')).not.toContain('Measured by')
  })

  it('renders no QR image when qrDataUrl is absent and keeps the URL text', async () => {
    const { pageCount, pages } = await renderOwner({ qrDataUrl: null })
    expect(pageCount).toBe(2)
    expect(pages[1]).toContain('weaver.newmexicowaterdata.org/location/WL-0217')
  })

  it('renders page 2 cleanly with batch defaults (no chart, QR or staff contact)', async () => {
    const { pageCount, pages } = await renderOwner({
      hydrographImage: null,
      qrDataUrl: null,
      fieldStaffContact: null,
      includeConfidentialContacts: false,
    })
    expect(pageCount).toBe(2)
    const page2 = pages[1].replace(/\s+/g, ' ')
    expect(page2).toContain('See your well data online')
    expect(page2).toContain('weaver.newmexicowaterdata.org/location/WL-0217')
    expect(page2).not.toContain('Measured by')
    expect(page2).not.toContain('undefined')
  })

  it('fixture 16 mockup data prints all six owner readings and the latest value', async () => {
    const { pageCount, pages } = await renderOwner({
      observations: fixture16.observations,
      yearSpan: fixture16.yearSpan,
    })
    expect(pageCount).toBe(2)
    expect(pages[1].replace(/\s+/g, ' ')).toContain(
      'Last recorded: 30.85 ft (03/11/2025)'
    )
    for (const date of [
      '03/11/2025',
      '11/28/2023',
      '06/13/2023',
      '03/17/2022',
      '04/13/2021',
      '03/04/2021',
    ]) {
      expect(pages[1]).toContain(date)
    }
    expect(pages[0]).toContain('32.95')
  })

  it('defaults blank units to ft and warns once per render with well identity and field names', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const { pages } = await renderOwner({
        well: { ...makeWell(), well_depth_unit: '', measuring_point_height_unit: null },
      })
      expect(pages[1].replace(/\s+/g, ' ')).toContain('312.00 ft')
      expect(pages[1].replace(/\s+/g, ' ')).toContain('2.10 ft')
      expect(warn).toHaveBeenCalledTimes(1)
      const message = String(warn.mock.calls[0][0])
      expect(message).toContain('WL-0217')
      expect(message).toContain('Mesa Redonda Ranch Well 2')
      expect(message).toContain('well_depth_unit and measuring_point_height_unit')
      expect(message).toContain('defaulting units to ft')
    } finally {
      warn.mockRestore()
    }
  })

  it('prints m when units are present and does not warn', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const { pages } = await renderOwner({
        well: { ...makeWell(), well_depth_unit: 'm', measuring_point_height_unit: 'meters' },
      })
      expect(pages[1].replace(/\s+/g, ' ')).toContain('312.00 m')
      expect(pages[1].replace(/\s+/g, ' ')).toContain('2.10 m')
      expect(warn).not.toHaveBeenCalled()
    } finally {
      warn.mockRestore()
    }
  })

  it('does not warn when the value is missing even if its unit is blank', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const { pages } = await renderOwner({
        well: {
          ...makeWell(),
          well_depth: null,
          measuring_point_height: null,
          well_depth_unit: '',
          measuring_point_height_unit: '  ',
        },
      })
      expect(warn).not.toHaveBeenCalled()
      const p2 = pages[1].replace(/\s+/g, ' ')
      expect(p2).toContain('Well Depth')
      expect(p2).toContain('MP Height')
      expect(p2).not.toContain('312.00')
    } finally {
      warn.mockRestore()
    }
  })

  it('null hydrograph image renders the fixed empty chart box without crashing', async () => {
    const blob = await pdf(
      createElement(FieldCompilationNotesPdf, {
        well: fixture05.well as unknown as IWell,
        contacts: fixture05.contacts as unknown as IContact[],
        assets: [],
        observations: fixture05.observations as any[],
        sensorDeployments: fixture05.sensorDeployments as any,
        sampleMethodsBySampleId: {},
        hydrographImage: null,
        includeConfidentialContacts: true,
      }) as any
    ).toBlob()
    const { pageCount, pages } = await extractPdfText(blob)
    expect(pageCount).toBe(2)
    expect(pages[1]).toContain('Today\'s Measurement')
  })
})
