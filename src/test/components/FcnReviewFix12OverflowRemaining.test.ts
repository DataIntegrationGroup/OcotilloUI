/**
 * BDMS-1634 PR #443 — Copilot fix 12 (review 6378287350, comment 4951605686,
 * completion of commit 40038c37): the remaining unbounded page-1 ruled fields
 * — Location Notes, Measurement Notes and MP Description — now carry the same
 * fit-to-envelope policy (fitText shrinks type to the mockup line-count box),
 * so arbitrarily long values cannot push the unbreakable New Measurement block
 * onto a second physical page while fixture/mockup content stays unchanged.
 */
import { createElement } from 'react'
import { pdf } from '@react-pdf/renderer'
import { describe, expect, it } from 'vitest'
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'
import fixture01 from '@/test/fcn/fixtures/01-full-contacts.json'
import fixture09 from '@/test/fcn/fixtures/09-long-site-note.json'
import { FieldCompilationNotesPdf } from '@/components/pdf/FieldCompilationNotesPdf'
import {
  locationNotesOfType,
  measuringNotesText,
  text,
} from '@/components/pdf/fieldCompilation/model/format'
import { FIT_FLOOR, fitFontSize, resolveTypography } from '@/components/pdf/fieldCompilation/primitives/fitText'
import { CONTENT_WIDTH, RULED_LABEL_WIDTH, RULED_RIGHT_INSET } from '@/components/pdf/fieldCompilation/styles/layout'
import { fcnStyles as s } from '@/components/pdf/fieldCompilation/styles/sheet'
import { RULE_PITCH } from '@/components/pdf/fieldCompilation/styles/tokens'
import type { IWell } from '@/interfaces/ocotillo'

const renderSheet = async (well: IWell, fixture: typeof fixture09) => {
  const blob = await pdf(
    createElement(FieldCompilationNotesPdf, {
      well,
      contacts: (fixture as any).contacts,
      assets: [],
      observations: (fixture as any).observations,
      sensorDeployments: [],
      hydrographImage: null,
      printedAt: new Date((fixture as any).printedAt),
    }) as any
  ).toBlob()

  const data = new Uint8Array(await blob.arrayBuffer())
  const document = await pdfjsLib.getDocument({ data }).promise
  const pages: string[] = []
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
    const page = await document.getPage(pageNumber)
    const textContent = await page.getTextContent()
    pages.push(textContent.items.map((item: any) => item.str).join(''))
  }
  return { pageCount: document.numPages, pages }
}

const ruledFit = (lines: number) => ({
  width: CONTENT_WIDTH - RULED_LABEL_WIDTH - RULED_RIGHT_INSET,
  height: lines * RULE_PITCH,
  lines,
})

describe('fix-12 fit envelopes clear the fixture/mockup values', () => {
  it.each([fixture01, fixture09])('fixture $name fields fit their mockup envelope unshrunk', (fixture) => {
    const well = fixture.well as unknown as IWell
    const typography = resolveTypography(s.ruledText)
    expect(
      fitFontSize({ ...typography, ...ruledFit(3), text: locationNotesOfType(well, 'General') })
    ).toBe(typography.fontSize)
    expect(
      fitFontSize({ ...typography, ...ruledFit(3), text: measuringNotesText(well) })
    ).toBe(typography.fontSize)
    expect(
      fitFontSize({ ...typography, ...ruledFit(2), text: text(well.measuring_point_description) })
    ).toBe(typography.fontSize)
  })

  it('floor boundary: extreme values shrink but never below FIT_FLOOR', () => {
    const typography = resolveTypography(s.ruledText)
    for (const [lines, value] of [
      [3, locationNotesOfType(fixture01.well as unknown as IWell, 'General') + ' ' + 'x'.repeat(400)],
      [3, measuringNotesText(fixture01.well as unknown as IWell) + ' ' + 'y'.repeat(400)],
      [2, 'z'.repeat(600)],
    ] as const) {
      const fitted = fitFontSize({ ...typography, ...ruledFit(lines), text: value })
      expect(fitted).toBeLessThan(typography.fontSize)
      expect(fitted).toBeGreaterThanOrEqual(FIT_FLOOR)
    }
  })
})

describe('fix-12 one-page-per-well with long Location/Measurement Notes and MP Description', () => {
  it('extreme values for all three fields still render one page with New Measurement on page 1', async () => {
    const well = structuredClone(fixture09.well) as any
    well.current_location.properties.notes.push({
      id: 99,
      note_type: 'General',
      content: Array.from(
        { length: 60 },
        (_, i) => `general location guidance item ${i} continues past the cap`
      ).join(' '),
      created_at: '2026-01-01T00:00:00Z',
    })
    well.measuring_notes = [
      {
        id: 98,
        note_type: 'Meas',
        content: Array.from(
          { length: 60 },
          (_, i) => `measure from the north casing mark leg ${i} is long`
        ).join(' '),
        created_at: '2026-01-01T00:00:00Z',
      },
    ]
    well.measuring_point_description = Array.from(
      { length: 40 },
      (_, i) => `mp description for pick point leg ${i} keeps going`
    ).join(' ')

    const { pageCount, pages } = await renderSheet(well, fixture09 as any)
    expect(pageCount).toBe(2) // BDMS-1635: field sheet + owner leave-behind (page 2)
    // New Measurement block still on page 1.
    expect(pages[0]).toContain('M5')
    expect(pages[0]).toContain('DTW BGS (ft)')
    // The fit policy shrank type instead of cutting text: no ellipsis markers.
    expect(pages[0]).not.toContain('\u2026')
  })

  it('fixture-length content for the three fields renders unelided', async () => {
    const well = structuredClone(fixture09.well) as any
    // fixture 01 carries the longest General location notes / MP description.
    const f01 = fixture01.well as unknown as IWell
    well.current_location.properties.notes = [
      ...well.current_location.properties.notes,
      ...((f01.current_location?.properties?.notes ?? []) as any[]),
    ]
    well.measuring_point_description = f01.measuring_point_description
    const { pageCount, pages } = await renderSheet(well, fixture09 as any)
    expect(pageCount).toBe(2) // BDMS-1635: field sheet + owner leave-behind (page 2)
    expect(pages[0]).toContain('M5')
    // The copied longest-observed values fit their envelope: fit is identity.
    const typography = resolveTypography(s.ruledText)
    expect(
      fitFontSize({
        ...typography,
        ...ruledFit(3),
        text: locationNotesOfType(f01, 'General'),
      })
    ).toBe(typography.fontSize)
  })
})
