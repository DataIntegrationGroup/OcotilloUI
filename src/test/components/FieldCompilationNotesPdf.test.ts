import { createElement } from 'react'
import { Document, pdf } from '@react-pdf/renderer'
import { describe, expect, it } from 'vitest'
import { inflate } from 'pako'
import fixture08 from '../fcn/fixtures/08-non-water-level-only.json'
import fixture11 from '../fcn/fixtures/11-max-sensor-deployments.json'
import fixture13 from '../fcn/fixtures/13-acoustic-full.json'
import fixture14 from '../fcn/fixtures/14-acoustic-partial.json'
import fixture15 from '../fcn/fixtures/15-removed-only.json'
import { FieldCompilationNotesPdf } from '@/components/pdf/FieldCompilationNotesPdf'
import { buildFieldSheetModel } from '@/components/pdf/fieldCompilation/model/buildFieldSheetModel'
import { yearSpanOf } from '@/components/pdf/fieldCompilation/model/format'
import { formatSheetDate } from '@/components/pdf/fieldCompilation/model/format'
import type { IContact, IWell } from '@/interfaces/ocotillo'
import { formatContactPhones } from '@/components/pdf/fieldCompilationPhoneFormatter'
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'

const makeContact = (phones: NonNullable<IContact['phones']>): IContact =>
  ({
    id: 1,
    name: 'Test Contact',
    created_at: new Date('2026-01-01T00:00:00Z'),
    release_status: 'public',
    role: 'Primary',
    phones,
  }) as IContact

const makeWell = (): IWell =>
  ({
    id: 1,
    name: 'Well-1',
    thing_type: 'water-well',
    location_id: 1,
    created_at: '2026-01-01T00:00:00Z',
    release_status: 'public',
    alternate_ids: [
      {
        id: 10,
        created_at: '2026-01-01T00:00:00Z',
        release_status: 'public',
        alternate_id: 'SITE-1',
        alternate_organization: 'NMBGMR',
        relation: 'same_as',
      },
    ],
    current_location: {
      properties: {
        utm_coordinates: {
          easting: 123456,
          northing: 654321,
        },
        notes: [],
      },
    },
    site_notes: [],
    notes: [],
    measuring_notes: [],
    measuring_point_description: 'Top of casing',
  }) as unknown as IWell

const decodePdfStreams = (pdfText: string) => {
  const streamPattern = /stream\r?\n([\s\S]*?)\r?\nendstream/g
  const decoded: string[] = []

  for (const match of pdfText.matchAll(streamPattern)) {
    const streamContent = match[1]
    const bytes = Uint8Array.from(
      streamContent,
      (char) => char.charCodeAt(0) & 0xff
    )

    try {
      decoded.push(inflate(bytes, { to: 'string' }))
    } catch {
      // Ignore non-deflated streams.
    }
  }

  return decoded.join('\n')
}

const extractPdfText = async (pdfBlob: Blob) => {
  const data = new Uint8Array(await pdfBlob.arrayBuffer())

  const document = await pdfjsLib.getDocument({
    data,
  }).promise

  const pages: string[] = []

  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
    const page = await document.getPage(pageNumber)
    const textContent = await page.getTextContent()

    pages.push(textContent.items.map((item: any) => item.str).join(''))
  }

  return {
    pageCount: document.numPages,
    text: pages.join('\n'),
    pages,
  }
}

describe('formatContactPhones', () => {
  it('formats a single phone number with its type', () => {
    const contact = makeContact([
      {
        id: 1,
        created_at: new Date('2026-01-01T00:00:00Z'),
        release_status: 'public',
        contact_id: 1,
        phone_number: '5053300761',
        phone_type: 'Primary',
      },
    ])

    expect(formatContactPhones(contact)).toBe('Primary: (505) 330-0761')
  })

  it('includes all phone numbers in stored order on separate lines', () => {
    const contact = makeContact([
      {
        id: 1,
        created_at: new Date('2026-01-01T00:00:00Z'),
        release_status: 'public',
        contact_id: 1,
        phone_number: '5053300761',
        phone_type: 'Work',
      },
      {
        id: 2,
        created_at: new Date('2026-01-01T00:00:00Z'),
        release_status: 'public',
        contact_id: 1,
        phone_number: '15755551212',
        phone_type: 'Mobile',
      },
    ])

    expect(formatContactPhones(contact)).toBe(
      'Work: (505) 330-0761\nMobile: +1 (575) 555-1212'
    )
  })

  it('renders unlabeled numbers without a type prefix', () => {
    const contact = makeContact([
      {
        id: 1,
        created_at: new Date('2026-01-01T00:00:00Z'),
        release_status: 'public',
        contact_id: 1,
        phone_number: '5053300761',
        phone_type: '',
      },
    ])

    expect(formatContactPhones(contact)).toBe('(505) 330-0761')
  })

  it('ignores empty numbers and falls back to dash when none remain', () => {
    const contact = makeContact([
      {
        id: 1,
        created_at: new Date('2026-01-01T00:00:00Z'),
        release_status: 'public',
        contact_id: 1,
        phone_number: '   ',
        phone_type: 'Primary',
      },
    ])

    expect(formatContactPhones(contact)).toBe('-')
    expect(formatContactPhones(undefined)).toBe('-')
  })
})

describe('FieldCompilationNotesPdf', () => {
  it('renders the single page-1 sheet when no hydrograph image is provided', async () => {
    const pdfBlob = await pdf(
      createElement(FieldCompilationNotesPdf, {
        well: makeWell(),
        contacts: [makeContact([])],
        assets: [],
        observations: [],
        sensorDeployments: [],
        hydrographImage: null,
        includeOwnerPage: false,
      }) as any
    ).toBlob()

    const { pageCount, pages } = await extractPdfText(pdfBlob)

    // BDMS-1634 INTENTIONAL CHANGE (reviewed on its own): the batch/default
    // packet was four pages per sheet; page-1 parity with the pinned mockup
    // (pass 13) collapses it to one. The owner leave-behind is BDMS-1635.
    expect(pageCount).toBe(1)

    // Page 1 labels follow OcotilloMockups field-notes-mockup.html (pass 13).
    expect(pages[0]).toContain('Field Compilation Notes')
    expect(pages[0]).toMatch(/Printed \d{2}\/\d{2}\/\d{4}/)
    expect(pages[0]).toContain('Well-1')
    expect(pages[0]).toContain('SITE-1')
    // Contacts (Primary / Secondary cards)
    expect(pages[0]).toContain('Test Contact')
    // Ruled blocks + MP description
    expect(pages[0]).toContain('Location Notes')
    expect(pages[0]).toContain('Directions')
    expect(pages[0]).toContain('Top of casing')
    // Last Measurements table header (th text is uppercased by textTransform)
    expect(pages[0]).toContain('DATE')
    expect(pages[0]).toContain('DTW BELOW MP (FT)')
    expect(pages[0]).toContain('METHOD')
    expect(pages[0]).toContain('LEVEL STATUS')
    expect(pages[0]).toContain('STAFF')
    expect(pages[0]).toContain('SITE NOTES')
    // No deployments -> no Installed Equipment band at all (mockup pass 12).
    expect(pages[0].replace(/\s+/g, '')).not.toContain('INSTALLEDEQUIPMENT')
    // New Measurement write-in grid
    expect(pages[0]).toContain('M5')
    expect(pages[0]).not.toContain('Tape Correction (ft)') // mockup pass 5: correction rows removed
    expect(pages[0]).toContain('DTW BGS (ft)')
    // Empty values print blank, never a dash placeholder
    expect(pages[0]).not.toMatch(/(^|\s)-(\s|$)/)
  })

  it('printedAt prop fixes the printed date; omitting it keeps wall-clock behavior', async () => {
    const fixed = await pdf(
      createElement(FieldCompilationNotesPdf, {
        well: makeWell(),
        contacts: [],
        assets: [],
        observations: [],
        sensorDeployments: [],
        hydrographImage: null,
        printedAt: new Date('2026-12-09T12:00:00Z'),
        includeOwnerPage: false,
      }) as any
    ).toBlob()
    const fixedText = await extractPdfText(fixed)
    expect(fixedText.pages[0]).toContain('Printed 12/09/2026')

    // Default (prop omitted): the component reads new Date() at render time.
    const wall = await pdf(
      createElement(FieldCompilationNotesPdf, {
        well: makeWell(),
        contacts: [],
        assets: [],
        observations: [],
        sensorDeployments: [],
        hydrographImage: null,
      }) as any
    ).toBlob()
    const wallText = await extractPdfText(wall)
    expect(wallText.pages[0]).toContain(formatSheetDate(new Date()))
  })

  it('renders empty states when no assets / observations / sensor data', async () => {
    const pdfBlob = await pdf(
      createElement(FieldCompilationNotesPdf, {
        well: makeWell(),
        contacts: [],
        assets: [],
        observations: [],
        sensorDeployments: [],
        hydrographImage: null,
        includeOwnerPage: false,
      }) as any
    ).toBlob()

    const { pageCount, pages } = await extractPdfText(pdfBlob)

    expect(pageCount).toBe(1)
    // No images: no frames and no stack caption are drawn
    expect(pages[0]).not.toContain('Most recently updated photos')
  })

  it('renders with confidential contacts excluded', async () => {
    const pdfBlob = await pdf(
      createElement(FieldCompilationNotesPdf, {
        well: makeWell(),
        contacts: [
          { ...makeContact([]), release_status: 'confidential' } as any,
        ],
        assets: [],
        observations: [],
        sensorDeployments: [],
        hydrographImage: null,
        includeConfidentialContacts: false,
        includeOwnerPage: false,
      }) as any
    ).toBlob()

    const { pageCount } = await extractPdfText(pdfBlob)

    expect(pageCount).toBe(1)
  })

  it('hydrographImage stays accepted for callers but is never printed', async () => {
    const pdfBlob = await pdf(
      createElement(FieldCompilationNotesPdf, {
        well: makeWell(),
        contacts: [],
        assets: [],
        observations: [{ observation_datetime: '2024-06-01T00:00:00Z' }] as any[],
        sensorDeployments: [],
        hydrographImage: '/hydro.png',
        includeOwnerPage: false,
      }) as any
    ).toBlob()

    const { pageCount, pages } = await extractPdfText(pdfBlob)

    expect(pageCount).toBe(1)
    expect(pages[0]).not.toContain('Hydrograph unavailable')
  })

  it('standalone={false} embeds the bare single sheet page for a parent document', async () => {
    const pdfBlob = await pdf(
      createElement(
        Document,
        null,
        createElement(FieldCompilationNotesPdf, {
          well: makeWell(),
          contacts: [],
          assets: [],
          observations: [],
          sensorDeployments: [],
          hydrographImage: null,
          standalone: false,
          includeOwnerPage: false,
        }) as any
      ) as any
    ).toBlob()

    const { pageCount, pages } = await extractPdfText(pdfBlob)
    expect(pageCount).toBe(1)
    expect(pages[0]).toContain('Field Compilation Notes')
  })
})

describe('real-data wiring (single-well + batch paths)', () => {
  const readings = [
    { observation_datetime: '2026-10-21T17:00:00Z', depth_to_water_bgs: 39.52, measuring_point_height: 2.1, sample_id: 102 },
    { observation_datetime: '2026-04-14T17:00:00Z', depth_to_water_bgs: 39.18, measuring_point_height: 2.1, sample_id: 101 },
  ]

  it('prints Last Measurements · Method / Staff from the sample maps (preview + batch)', async () => {
    const pdfBlob = await pdf(
      createElement(FieldCompilationNotesPdf, {
        well: makeWell(),
        contacts: [],
        assets: [],
        observations: readings as any[],
        sensorDeployments: [],
        hydrographImage: null,
        sampleMethodsBySampleId: { 101: 'Steel tape', 102: 'Electric tape' },
        sampleContactsBySampleId: {
          '101': { id: 1, name: 'Jordan Tate', created_at: new Date('2026-01-01T00:00:00Z'), release_status: 'public', role: 'Field Staff' },
          '102': { id: 2, name: 'Ethan Mamer', created_at: new Date('2026-01-01T00:00:00Z'), release_status: 'public', role: 'Field Staff' },
        },
        includeOwnerPage: false,
      }) as any
    ).toBlob()
    const { pageCount, pages } = await extractPdfText(pdfBlob)
    expect(pageCount).toBe(1)
    expect(pages[0]).toContain('Electric tape')
    expect(pages[0]).toContain('Steel tape')
    expect(pages[0]).toContain('Ethan Mamer')
    expect(pages[0]).toContain('Jordan Tate')
  })

  it('falls back to the well-show row fields when no sample maps are passed', () => {
    const m = buildFieldSheetModel({
      well: makeWell(),
      contacts: [],
      assets: [],
      observations: readings.map((r, i) => ({
        ...r,
        water_level_method: i === 0 ? 'Electric tape' : 'Steel tape',
        water_level_measuring_staff: i === 0 ? 'Ethan Mamer' : 'Jordan Tate',
      })) as any[],
      sensorDeployments: [],
      sampleMethodsBySampleId: {},
      includeConfidentialContacts: true,
    })
    expect(m.lastRows.map((r) => [r.method, r.staff])).toEqual([
      ['Electric tape', 'Ethan Mamer'],
      ['Steel tape', 'Jordan Tate'],
    ])
  })

  it('sample-map values win over the row fields; "-" maps print blank', () => {
    const m = buildFieldSheetModel({
      well: makeWell(),
      contacts: [],
      assets: [],
      observations: [{ ...readings[0], water_level_method: 'Row method' }] as any[],
      sensorDeployments: [],
      sampleMethodsBySampleId: { 102: 'Electric tape' },
      sampleContactsBySampleId: {
        '102': { id: 1, name: '-', created_at: new Date('2026-01-01T00:00:00Z'), release_status: 'public', role: 'Field Staff' },
      },
      includeConfidentialContacts: true,
    })
    expect(m.lastRows[0].method).toBe('Electric tape')
    expect(m.lastRows[0].staff).toBe('')
  })
})

/**
 * Installed equipment + identity-grid parity with the mockup (passes 10/12),
 * driven by the frozen fixtures in src/test/fcn/fixtures — same prop shape the
 * render harness passes. hydrographImage stays null: the owner page is BDMS-1635,
 * and the fixture wells print their equipment on page 1 either way.
 */
const renderFixture = async (fixture: Record<string, any>) => {
  const blob = await pdf(
    createElement(FieldCompilationNotesPdf, {
      well: fixture.well,
      contacts: fixture.contacts,
      assets: fixture.assets,
      observations: fixture.observations,
      sensorDeployments: fixture.sensorDeployments,
      sampleMethodsBySampleId: fixture.sampleMethodsBySampleId ?? {},
      fieldStaffContact: fixture.fieldStaffContact,
      yearSpan: yearSpanOf(fixture.observations),
      hydrographImage: null,
      standalone: fixture.options.standalone,
      includeOwnerPage: fixture.options.includeOwnerPage,
      printedAt: new Date(fixture.printedAt),
    }) as any
  ).toBlob()
  return extractPdfText(blob)
}

/** Every needle must appear, strictly after the previous one. */
const expectInOrder = (text: string, needles: string[]) => {
  let from = 0
  for (const needle of needles) {
    const at = text.indexOf(needle, from)
    expect(at, `missing or out of order: ${needle}`).toBeGreaterThanOrEqual(0)
    from = at + needle.length
  }
}

describe('Installed equipment blocks (mockup pass 12)', () => {
  it('fixture 13: sounder prints facts then the full settings line, note pushed right', async () => {
    const { pageCount, pages } = await renderFixture(fixture13)
    // BDMS-1635 INTENTIONAL: owner-on fixtures now print 2 pages per sheet.
    expect(pageCount).toBe(2)
    // The band uppercases itself and letter-spaces (extracts spaced out);
    // the pair labels uppercase too (mockup `.eq .k{text-transform:uppercase}`).
    expect(pages[0].replace(/\s+/g, '')).toContain('INSTALLEDEQUIPMENT')
    expectInOrder(pages[0], [
      'Acoustic Sounder',
      'MODEL',
      'Wellntel Home Static North',
      'CABLE LENGTH (FT)',
      '1.67',
      'REC INTERVAL (HR)',
      '8',
      'INSTALLED',
      '06/10/2020',
      'MIN SOUND DEPTH',
      '100',
      'START FREQUENCY',
      '220',
      'END FREQUENCY',
      '300',
      'MAGNITUDE',
      '2',
      'MIC GAIN',
      'On',
      'Downloaded 10/21/2026',
    ])
    // No dashes anywhere on the sheet page.
    expect(pages[0]).not.toMatch(/(^|\s)-(\s|$)/)
  })

  it('fixture 14: stops after End Frequency; no Magnitude / Mic Gain pairs', async () => {
    const { pages } = await renderFixture(fixture14)
    expect(pages[0]).toContain('END FREQUENCY')
    expect(pages[0]).not.toContain('MAGNITUDE')
    expect(pages[0]).not.toContain('MIC GAIN')
    // The null Mic Gain never prints a raw bit either.
    expect(pages[0]).not.toMatch(/(^|\s)-(\s|$)/)
  })

  it('fixture 15: removed deployments only -> no Installed Equipment band', async () => {
    const { pages } = await renderFixture(fixture15)
    expect(pages[0].replace(/\s+/g, '')).not.toContain('INSTALLEDEQUIPMENT')
    expect(pages[0]).not.toContain('Pressure Transducer')
    expect(pages[0]).not.toContain('Barometric Logger')
  })

  it('fixture 11: the cap stays two devices — Level TROLL prints exactly twice', async () => {
    const { pages } = await renderFixture(fixture11)
    // Name slot prints sensor_type ('Pressure Transducer'); the two newest
    // devices both carry model 'Level TROLL 400' — exactly twice, no third.
    const occurrences = pages[0].split('Level TROLL').length - 1
    expect(occurrences).toBe(2)
  })

  it('a device with missing facts prints only its name; no dash, no (unattached)', async () => {
    const bare = {
      id: 'bare-1',
      isUnattached: false,
      sensor_name: '-',
      sensor_type: 'Pressure Transducer',
      sensor_model: '-',
      serial_no: '-',
      hanging_cable_length: null,
      recording_interval: null,
      recording_interval_units: null,
      datetime_installed: null,
      datetime_removed: null,
      notes: '-',
      nma_WI_MinSoundDepth: null,
      nma_WI_StartFrequency: null,
      nma_WI_EndFrequency: null,
      nma_WI_Magnitude: null,
      nma_WI_MicGain: null,
      nma_WI_Duration: null,
    } as any
    const unattached = { ...bare, id: 'un-1', isUnattached: true, sensor_name: '(unattached)' } as any
    const blob = await pdf(
      createElement(FieldCompilationNotesPdf, {
        well: makeWell(),
        contacts: [],
        assets: [],
        observations: [],
        sensorDeployments: [bare, unattached],
        hydrographImage: null,
      }) as any
    ).toBlob()
    const { pages } = await extractPdfText(blob)
    expect(pages[0].replace(/\s+/g, '')).toContain('INSTALLEDEQUIPMENT')
    expect(pages[0]).toContain('Pressure Transducer')
    expect(pages[0]).not.toContain('(unattached)')
    expect(pages[0]).not.toMatch(/(^|\s)-(\s|$)/)
  })

  it('identity grid carries Well Depth / MP Height after Latitude, in order', async () => {
    const well = makeWell()
    ;(well as any).current_location.geometry = { coordinates: [-102.59333, 34.30155, 0] }
    ;(well as any).well_depth = 312
    ;(well as any).measuring_point_height = 2.1
    const blob = await pdf(
      createElement(FieldCompilationNotesPdf, {
        well,
        contacts: [],
        assets: [],
        observations: [],
        sensorDeployments: [],
        hydrographImage: null,
      }) as any
    ).toBlob()
    const { pages } = await extractPdfText(blob)
    expectInOrder(pages[0], ['Latitude', '34.30155', 'Well Depth (ft)', '312.00', 'MP Height (ft)', '2.10'])
    // MP Description ends the notes; no Well Depth after it.
    const mpAt = pages[0].indexOf('Top of casing')
    expect(mpAt).toBeGreaterThanOrEqual(0)
    expect(pages[0].slice(mpAt)).not.toContain('Well Depth')
  })
})

describe('Copilot review fixes (PR #443)', () => {
  const phone = (id: number, number: string, type: string) => ({
    id,
    created_at: new Date('2026-01-01T00:00:00Z'),
    release_status: 'public',
    contact_id: 1,
    phone_number: number,
    phone_type: type,
  })

  it('site notes print when there are no water-level readings (fixture 08)', async () => {
    const m = buildFieldSheetModel({
      well: fixture08.well as unknown as IWell,
      contacts: fixture08.contacts as unknown as IContact[],
      assets: [],
      observations: fixture08.observations as any[],
      sensorDeployments: [],
      sampleMethodsBySampleId: {},
      includeConfidentialContacts: true,
    })
    expect(m.lastRows).toEqual([
      {
        date: '',
        dtw: '',
        method: '',
        status: '',
        staff: '',
        siteNotes: 'Casing cap replaced 10/21; gate chain repaired.',
      },
    ])

    const { pageCount, pages } = await renderFixture(fixture08)
    // BDMS-1635 INTENTIONAL: owner-on fixture prints 2 pages per sheet.
    expect(pageCount).toBe(2)
    expect(pages[0]).toContain('Casing cap replaced 10/21; gate chain repaired.')
  })

  it('mobile-only secondary contact prints its number in the Phone slot', async () => {
    const blob = await pdf(
      createElement(FieldCompilationNotesPdf, {
        well: makeWell(),
        contacts: [
          { ...makeContact([phone(1, '5755550123', 'Primary')]), contact_type: 'primary' },
          {
            ...makeContact([phone(2, '5755550148', 'Mobile')]),
            name: 'Second Contact',
            contact_type: 'secondary',
          },
        ],
        assets: [],
        observations: [],
        sensorDeployments: [],
        hydrographImage: null,
      }) as any
    ).toBlob()
    const { pages } = await extractPdfText(blob)
    expect(pages[0]).toContain('(575) 555-0148')
  })

  it('a non-mobile secondary number still takes precedence over mobile', async () => {
    const blob = await pdf(
      createElement(FieldCompilationNotesPdf, {
        well: makeWell(),
        contacts: [
          { ...makeContact([phone(1, '5755550123', 'Primary')]), contact_type: 'primary' },
          {
            ...makeContact([
              phone(2, '5755550111', 'Work'),
              phone(3, '5755550148', 'Mobile'),
            ]),
            name: 'Second Contact',
            contact_type: 'secondary',
          },
        ],
        assets: [],
        observations: [],
        sensorDeployments: [],
        hydrographImage: null,
      }) as any
    ).toBlob()
    const { pages } = await extractPdfText(blob)
    expect(pages[0]).toContain('(575) 555-0111')
    expect(pages[0]).not.toContain('555-0148')
  })

  it('ident grid labels follow the source units; values stay unchanged', async () => {
    const well = makeWell()
    ;(well as any).current_location.properties.elevation = 645.29
    ;(well as any).current_location.properties.elevation_unit = 'm'
    ;(well as any).well_depth = 95.1
    ;(well as any).well_depth_unit = 'm'
    ;(well as any).measuring_point_height = 0.64
    ;(well as any).measuring_point_height_unit = 'metres'
    const blob = await pdf(
      createElement(FieldCompilationNotesPdf, {
        well,
        contacts: [],
        assets: [],
        observations: [],
        sensorDeployments: [],
        hydrographImage: null,
      }) as any
    ).toBlob()
    const { pages } = await extractPdfText(blob)
    expectInOrder(pages[0], [
      'Elevation (m)',
      '645.29',
      'Well Depth (m)',
      '95.10',
      'MP Height (m)',
      '0.64',
    ])
  })
})
