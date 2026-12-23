/**
 * Copilot review fix 10 (PR #443, comment 4951605986): the field-sheet module
 * used to call Font.registerHyphenationCallback at import time, which leaked
 * into every other report sharing react-pdf's font store. Wrapping is now
 * owned by fitText (metric-measured wrapping) and FcnText only resolves type;
 * nothing registers a hyphenation callback globally. These tests pin both
 * halves: the barrel registers nothing globally, and the field sheet still
 * renders unsplit words.
 */
import { createElement } from 'react'
import { Document, Font, Page, View, pdf } from '@react-pdf/renderer'
import { describe, expect, it } from 'vitest'
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'
// The folder's public boundary plus the document component that pulls in
// styles/tokens.ts: neither may register a hyphenation callback at import.
import '@/components/pdf/fieldCompilation'
import { FcnText } from '@/components/pdf/fieldCompilation/primitives/FcnText'
import { FieldCompilationNotesPdf } from '@/components/pdf/FieldCompilationNotesPdf'
import fixture13 from '@/test/fcn/fixtures/13-acoustic-full.json'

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

const LONG_WORD = 'Supercalifragilisticexpialidocious'

describe('Copilot fix 10 — scoped no-hyphenation (PR #443)', () => {
  it('importing the fieldCompilation barrel registers no global hyphenation callback', () => {
    // Before the fix, importing styles/tokens.ts ran
    // Font.registerHyphenationCallback((word) => [word]) at module load.
    expect(Font.getHyphenationCallback()).toBe(null)
  })

  it('FcnText renders plain text untouched when no fit/scale is passed', async () => {
    const blob = await pdf(
      (createElement(Document, null,
        createElement(Page, null,
          createElement(View, { style: { width: 300 } },
            createElement(FcnText, { style: { fontSize: 8 } }, LONG_WORD))) ) as any)
    ).toBlob()
    const { pages } = await extractPdfText(blob)
    // No callback and no fit: the word passes through exactly as authored.
    expect(pages[0]).toContain(LONG_WORD)
  })

  it('FcnText forwards every other prop (style, children)', async () => {
    const blob = await pdf(
      createElement(Document, null,
        createElement(Page, null,
          createElement(FcnText, { style: { fontSize: 8 } }, 'Forwarded'))) as any
    ).toBlob()
    const { pageCount, pages } = await extractPdfText(blob)
    expect(pageCount).toBe(1)
    expect(pages[0]).toContain('Forwarded')
  })

  it('field-sheet page 1 still renders unsplit (fixture 13)', async () => {
    const blob = await pdf(
      (createElement(FieldCompilationNotesPdf, {
        well: fixture13.well,
        contacts: fixture13.contacts,
        assets: [],
        observations: [],
        sensorDeployments: fixture13.sensorDeployments,
        sampleMethodsBySampleId: {},
        hydrographImage: null,
        standalone: true,
        printedAt: new Date(fixture13.printedAt),
      } as any) as any)
    ).toBlob()
    const { pageCount, pages } = await extractPdfText(blob)
    expect(pageCount).toBe(2) // BDMS-1635: field sheet + owner leave-behind (page 2)
    expect(pages[0].replace(/\s+/g, '')).toContain('INSTALLEDEQUIPMENT')
    // Long label stays unbroken — the scoped callback, not a global one.
    expect(pages[0]).toContain('Acoustic Sounder')
    expect(pages[0]).toContain('REC INTERVAL (HR)')
  })
})
