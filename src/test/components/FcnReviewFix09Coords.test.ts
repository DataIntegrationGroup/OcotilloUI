/**
 * BDMS-1634 Copilot review fix 09 (comment 4951605900): the identity-grid
 * Longitude/Latitude cells used to trust `coords` element-wise and call
 * `.toFixed(5)` on whatever was there. Missing or partially-null coordinates
 * threw mid-render and aborted the whole batch page. IdentGrid now routes both
 * elements through the shared `fixed()` helper, which prints blank for
 * non-numeric values and keeps numeric values at 5 decimals.
 *
 * Patterns copied from src/test/components/FieldCompilationNotesPdf.test.ts
 * (makeWell / extractPdfText); that file is read-only here.
 */
import { createElement } from 'react'
import { pdf } from '@react-pdf/renderer'
import { describe, expect, it } from 'vitest'
import { FieldCompilationNotesPdf } from '@/components/pdf/FieldCompilationNotesPdf'
import type { IWell } from '@/interfaces/ocotillo'
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'

const makeWell = (coordinates?: [number, number, number] | null): IWell =>
  ({
    id: 1,
    name: 'Well-1',
    thing_type: 'water-well',
    location_id: 1,
    created_at: '2026-01-01T00:00:00Z',
    release_status: 'public',
    alternate_ids: [],
    current_location: coordinates === null
      ? { properties: { utm_coordinates: { easting: 123456, northing: 654321 }, notes: [] } }
      : {
          properties: { utm_coordinates: { easting: 123456, northing: 654321 }, notes: [] },
          geometry: { coordinates },
        },
    site_notes: [],
    notes: [],
    measuring_notes: [],
    measuring_point_description: 'Top of casing',
  }) as unknown as IWell

const extractPdfText = async (pdfBlob: Blob) => {
  const data = new Uint8Array(await pdfBlob.arrayBuffer())
  const document = await pdfjsLib.getDocument({ data }).promise
  const pages: string[] = []
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
    const page = await document.getPage(pageNumber)
    const textContent = await page.getTextContent()
    pages.push(textContent.items.map((item: any) => item.str).join(''))
  }
  return pages.join('\n')
}

const renderWell = async (well: IWell) => {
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
  return extractPdfText(blob)
}

describe('IdentGrid coordinate formatting (Copilot review fix 09)', () => {
  it('full numeric coordinates still print to 5 decimals', async () => {
    const text = await renderWell(makeWell([-102.59333, 34.30155, 0]))
    expect(text).toContain('-102.59333')
    expect(text).toContain('34.30155')
  })

  it('partial coordinates (second element missing) print blank instead of throwing', async () => {
    // Before the fix: coords[1].toFixed(5) threw TypeError and aborted the page.
    const well = makeWell(undefined)
    ;(well.current_location as any).geometry = { coordinates: [-102.59333] }
    const text = await renderWell(well)
    expect(text).toContain('-102.59333')
    expect(text).toContain('Latitude')
    expect(text).not.toContain('NaN')
  })

  it('empty coordinates array prints blank for both cells', async () => {
    const well = makeWell(undefined)
    ;(well.current_location as any).geometry = { coordinates: [] }
    // Before the fix: coords[0].toFixed(5) threw on undefined.
    const text = await renderWell(well)
    expect(text).toContain('Longitude')
    expect(text).toContain('Latitude')
    expect(text).not.toContain('NaN')
  })

  it('null coordinate elements print blank', async () => {
    const well = makeWell(undefined)
    ;(well.current_location as any).geometry = { coordinates: [null, null, 0] }
    const text = await renderWell(well)
    expect(text).toContain('Longitude')
    expect(text).not.toContain('NaN')
    expect(text).not.toContain('null')
  })

  it('missing geometry keeps the previous blank-cell behavior', async () => {
    // No current_location.geometry at all: both cells blank, page renders.
    const text = await renderWell(makeWell(null))
    expect(text).toContain('Longitude')
    expect(text).toContain('Latitude')
    expect(text).not.toContain('NaN')
  })

  it('numeric coordinate with fewer decimals prints the fixed 5-decimal form', async () => {
    const text = await renderWell(makeWell([-102.5, 34.3, 0]))
    expect(text).toContain('-102.50000')
    expect(text).toContain('34.30000')
  })
})
