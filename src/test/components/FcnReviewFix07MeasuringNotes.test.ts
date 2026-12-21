import { createElement } from 'react'
import { pdf } from '@react-pdf/renderer'
import { describe, expect, it } from 'vitest'
import { inflate } from 'pako'
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'
import fixture01 from '@/test/fcn/fixtures/01-full-contacts.json'
import { FieldCompilationNotesPdf } from '@/components/pdf/FieldCompilationNotesPdf'
import { buildFieldSheetModel } from '@/components/pdf/fieldCompilation/model/buildFieldSheetModel'
import type { IContact, IWell } from '@/interfaces/ocotillo'

// BDMS-1634: Measurement Notes print on page 1 only when the well has
// measurement-specific instructions (Rob ruling, 2026-12-17); an empty field
// is omitted, matching the mockup parity contract.

const makeContact = (phones: NonNullable<IContact['phones']>): IContact =>
  ({
    id: 1,
    name: 'Test Contact',
    created_at: new Date('2026-01-01T00:00:00Z'),
    release_status: 'public',
    role: 'Primary',
    phones,
  }) as IContact

const makeWell = (overrides: Record<string, unknown> = {}): IWell =>
  ({
    id: 1,
    name: 'Well-1',
    thing_type: 'water-well',
    location_id: 1,
    created_at: '2026-01-01T00:00:00Z',
    release_status: 'public',
    current_location: { properties: { notes: [] } },
    site_notes: [],
    notes: [],
    measuring_notes: [],
    measuring_point_description: 'Top of casing',
    ...overrides,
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
  const document = await pdfjsLib.getDocument({ data }).promise
  const pages: string[] = []
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
    const page = await document.getPage(pageNumber)
    const textContent = await page.getTextContent()
    pages.push(textContent.items.map((item: any) => item.str).join(''))
  }
  return { pageCount: document.numPages, pages }
}

const buildModel = (well: IWell) =>
  buildFieldSheetModel({
    well,
    contacts: [],
    assets: [],
    observations: [],
    sensorDeployments: [],
    sampleMethodsBySampleId: {},
    includeConfidentialContacts: true,
  })

describe('measuring notes in the field-sheet model', () => {
  it('is a required model field that is "" when measuring_notes is empty or missing', () => {
    expect(buildModel(makeWell()).measuringNotes).toBe('')
    const withoutKey = makeWell()
    delete (withoutKey as unknown as Record<string, unknown>).measuring_notes
    expect(buildModel(withoutKey).measuringNotes).toBe('')
  })

  it('formats measurement-specific instructions like the legacy sheet did', () => {
    const m = buildModel(
      makeWell({
        measuring_notes: [
          { id: 1, content: '  Tape   correction\napply per MP ', note_type: null },
          { id: 2, content: 'Second instruction' },
          null,
          { id: 3, content: '   ' },
        ],
      })
    )
    // Legacy notesToText collapsed all whitespace runs to single spaces.
    expect(m.measuringNotes).toBe('Tape correction apply per MP\nSecond instruction')
  })
})

describe('Measurement Notes on page 1', () => {
  it('omits the field when no measurement notes exist', async () => {
    const pdfBlob = await pdf(
      createElement(FieldCompilationNotesPdf, {
        well: makeWell(),
        contacts: [makeContact([])],
        assets: [],
        observations: [],
        sensorDeployments: [],
        hydrographImage: null,
      }) as any
    ).toBlob()

    const { pageCount, pages } = await extractPdfText(pdfBlob)
    expect(pageCount).toBe(2) // BDMS-1635: field sheet + owner leave-behind (page 2)
    expect(pages[0].replace(/\s+/g, '')).not.toContain('MeasurementNotes')
  })

  it('prints recorded measurement-specific instructions on page 1', async () => {
    const pdfBlob = await pdf(
      createElement(FieldCompilationNotesPdf, {
        well: makeWell({
          measuring_notes: [
            { id: 1, content: 'Verify   tape zero before reading' },
          ],
        }),
        contacts: [],
        assets: [],
        observations: [],
        sensorDeployments: [],
        hydrographImage: null,
      }) as any
    ).toBlob()

    const { pageCount, pages } = await extractPdfText(pdfBlob)
    expect(pageCount).toBe(2) // BDMS-1635: field sheet + owner leave-behind (page 2)
    expect(pages[0].replace(/\s+/g, '')).toContain('MeasurementNotes')
    expect(pages[0]).toContain('Verify tape zero before reading')
  })

  it('omits the field for frozen fixture wells without dashes', async () => {
    const pdfBlob = await pdf(
      createElement(FieldCompilationNotesPdf, {
        well: (fixture01 as any).well ?? fixture01,
        contacts: [],
        assets: [],
        observations: [],
        sensorDeployments: [],
        hydrographImage: null,
      }) as any
    ).toBlob()

    const { pageCount, pages } = await extractPdfText(pdfBlob)
    expect(pageCount).toBe(2) // BDMS-1635: field sheet + owner leave-behind (page 2)
    expect(pages[0].replace(/\s+/g, '')).not.toContain('MeasurementNotes')
    expect(pages[0]).not.toContain('—')
  })
})
