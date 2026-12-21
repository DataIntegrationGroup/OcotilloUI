import { createElement } from 'react'
import { pdf } from '@react-pdf/renderer'
import { describe, expect, it } from 'vitest'
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'
import mockupFixture from '../../../scripts/fcn-fixtures/mockup-p1.json'
import { FieldCompilationNotesPdf } from '@/components/pdf/FieldCompilationNotesPdf'
import { buildWellMapsQrDataUrl } from '@/components/pdf/chemistry/wellQrCode'
import { fcnStyles as s } from '@/components/pdf/fieldCompilation/styles/sheet'

/** Frozen mockup data (scripts/fcn-fixtures/mockup-p1.json) through the real component. */
const renderFixture = async (mapsQrDataUrl: string | null, sensorDeployments?: unknown[]): Promise<Blob> => {
  const el = createElement(FieldCompilationNotesPdf, {
    well: mockupFixture.well,
    contacts: mockupFixture.contacts,
    assets: mockupFixture.assets,
    observations: mockupFixture.observations,
    sensorDeployments: sensorDeployments ?? mockupFixture.sensorDeployments,
    sampleMethodsBySampleId: mockupFixture.sampleMethodsBySampleId ?? {},
    mapsQrDataUrl,
    includeConfidentialContacts: true,
    standalone: true,
    printedAt: new Date(mockupFixture.printedAt),
  } as any)
  return pdf(el as any).toBlob()
}

const loadDoc = async (blob: Blob) => {
  const data = new Uint8Array(await blob.arrayBuffer())
  return pdfjsLib.getDocument({ data }).promise
}

describe('BDMS-1634 page-1 parity wiring', () => {
  it('builds the page-1 maps QR from the well coordinates and draws exactly one image XObject', async () => {
    const url = await buildWellMapsQrDataUrl(mockupFixture.well)
    expect(url).toMatch(/^data:image\/png;base64,/)

    const countImages = async (blob: Blob) => {
      const doc = await loadDoc(blob)
      const page = await doc.getPage(1)
      const ops = await page.getOperatorList()
      return ops.fnArray.filter((fn: number) => fn === pdfjsLib.OPS.paintImageXObject).length
    }
    // The mockup fixture carries three photos; the maps QR is the one extra.
    const base = await countImages(await renderFixture(null))
    expect(base).toBeGreaterThan(0)
    expect(await countImages(await renderFixture(url))).toBe(base + 1)
  })

  it('keeps the ident QR a 52x52 pt box', () => {
    expect(s.idqr.width).toBe(52)
    expect(s.idqr.height).toBe(52)
  })

  it('renders the mockup-value fixture to the field sheet plus owner leave-behind with its printed date', async () => {
    const doc = await loadDoc(await renderFixture(await buildWellMapsQrDataUrl(mockupFixture.well)))
    expect(doc.numPages).toBe(2) // BDMS-1635: field sheet + owner leave-behind
    const text = (await (await doc.getPage(1)).getTextContent())
      .items.map((i: any) => i.str).join('')
    expect(text).toContain('Field Compilation Notes')
    expect(text).toContain(new Date(mockupFixture.printedAt).toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' }))
  })

  it('hides the equipment section entirely when no deployment is on file', async () => {
    const flat = async (blob: Blob) => {
      const doc = await loadDoc(blob)
      const page = await doc.getPage(1)
      return (await page.getTextContent()).items.map((i: any) => i.str).join('')
    }
    // Bands letter-space on print; device names do not.
    const withData = await flat(await renderFixture(null))
    expect(withData).toContain('Barometric Logger')
    const empty = await flat(await renderFixture(null, []))
    expect(empty).not.toContain('Barometric Logger')
    expect(empty).not.toContain('Acoustic Sounder')
  })
})
