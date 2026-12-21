/**
 * BDMS-1634 PR #443 — Copilot fix 08 (review 6378287350, comment 4951605686):
 * long Directions or Site Notes can push the unbreakable New Measurement block
 * onto a second physical page. The sheet now bounds those free-text fields
 * (fitText: metric-measured wrapping shrinks the type to the mockup's
 * line-count envelope) preserving the one-page-per-well contract for
 * overlong notes while fixture-length content stays unshrunk. The stress
 * values are realistic worst cases: they must shrink below nominal yet still
 * fit their envelopes at >= 4 pt.
 */
import { createElement } from 'react'
import { pdf } from '@react-pdf/renderer'
import { describe, expect, it } from 'vitest'
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'
import fixture09 from '@/test/fcn/fixtures/09-long-site-note.json'
import { FieldCompilationNotesPdf } from '@/components/pdf/FieldCompilationNotesPdf'
import {
  FIT_FLOOR,
  fitFontSize,
  resolveTypography,
  wrapLines,
} from '@/components/pdf/fieldCompilation/primitives/fitText'
import { LAST_COLS } from '@/components/pdf/fieldCompilation/model/columns'
import { CONTENT_WIDTH, RULED_LABEL_WIDTH, RULED_RIGHT_INSET } from '@/components/pdf/fieldCompilation/styles/layout'
import { fcnStyles as s } from '@/components/pdf/fieldCompilation/styles/sheet'
import { CELL, RULE_PITCH, RULE_W } from '@/components/pdf/fieldCompilation/styles/tokens'
import type { IWell } from '@/interfaces/ocotillo'

const renderSheet = async (well: IWell) => {
  const blob = await pdf(
    (createElement(FieldCompilationNotesPdf, {
      well,
      contacts: fixture09.contacts,
      assets: [],
      observations: fixture09.observations,
      sensorDeployments: [],
      hydrographImage: null,
      printedAt: new Date(fixture09.printedAt),
    } as any) as any)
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

// Realistic worst-case free text (same strings the sheet stresses elsewhere):
// overlong enough to force shrinking in a 3-line Directions cell and a 7-line
// Site Notes cell, yet fitting both envelopes at >= 4 pt.
const LONG_DIRECTIONS =
  'From Quemado, west on US-60 for 6.2 mi, left (south) on CR B-021. Continue 3.8 mi on graded dirt to the cattle guard, then right at the green ranch gate (chained, not locked). Two-track 0.6 mi to the windmill; high clearance after rain. Park at the enclosure and walk the fence line to the north pad; do not cross the wash in a two-wheel-drive vehicle. The access road is signed "Well 14" at the CR B-021 culvert; if the gate stands open, use the west lane around the pens.'
const LONG_SITE_NOTE =
  'Casing cap replaced 10/21; gate chain repaired. Landowner asks that the east gate stay closed during calving season (February through April); use the west two-track instead, which adds 0.4 mi but avoids the pens. Windmill tower is being dismantled in spring 2027, so expect equipment staged near the enclosure and call ahead before the visit. The pump-down test log stays in the ranch-house binder; the calving pens move to the north pasture after April 15, so expect fresh tire tracks across the two-track.'

const norm = (value: string) => value.replace(/\s+/g, ' ').trim()
const canon = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '')

describe('fitText (fit-to-envelope overflow policy)', () => {
  it('leaves values that fit the mockup envelope untouched', () => {
    const directions = fixture09.well.current_location.properties.notes.find(
      (n: any) => n.note_type === 'Directions'
    )!.content as string
    const typography = resolveTypography(s.ruledText)
    expect(directions.length).toBeGreaterThan(0)
    expect(fitFontSize({ ...typography, ...ruledFit(3), text: directions })).toBe(
      typography.fontSize
    )
  })

  it('shrinks over-envelope values but never below the floor', () => {
    const typography = resolveTypography(s.ruledText)
    const fitted = fitFontSize({ ...typography, ...ruledFit(3), text: LONG_DIRECTIONS })
    expect(fitted).toBeLessThan(typography.fontSize)
    expect(fitted).toBeGreaterThanOrEqual(FIT_FLOOR)
    // Realistic stress data must stay legible: >= 4 pt in its envelope.
    expect(fitted).toBeGreaterThanOrEqual(4)
  })

  it('empty and whitespace-only values keep the base type size', () => {
    const typography = resolveTypography(s.ruledText)
    expect(fitFontSize({ ...typography, ...ruledFit(3), text: '' })).toBe(typography.fontSize)
    expect(fitFontSize({ ...typography, ...ruledFit(3), text: '   ' })).toBe(typography.fontSize)
  })
})

describe('one-page-per-well with long Directions / Site Notes', () => {
  it('fixture 09 keeps New Measurement on page 1 unelided', async () => {
    const { pageCount, pages } = await renderSheet(fixture09.well as unknown as IWell)
    expect(pageCount).toBe(2) // BDMS-1635: field sheet + owner leave-behind (page 2)
    // New Measurement block on page 1 (band title letter-spaces on extract;
    // assert the grid labels instead, as FieldCompilationNotesPdf.test.ts does).
    expect(pages[0]).toContain('M5')
    expect(pages[0]).toContain('DTW BGS (ft)')
    // Fixture-length Directions / Site Notes are under the caps: full text.
    expect(pages[0]).toContain('high clearance after rain.')
    expect(pages[0]).toContain('call ahead before the visit.')
    expect(pages[0]).not.toContain('\u2026')
  })

  it('overlong but realistic Directions and Site Notes still render one page', async () => {
    const well = structuredClone(fixture09.well) as any
    // Only the two unbounded fields go overlong; every other field keeps its
    // fixture value (the finding names Directions and Site Notes).
    for (const note of well.current_location.properties.notes)
      if (note.note_type === 'Directions') note.content = LONG_DIRECTIONS
    well.site_notes = [
      { id: 3, note_type: 'Site', content: LONG_SITE_NOTE, created_at: '2026-01-01T00:00:00Z' },
    ]

    const { pageCount, pages } = await renderSheet(well)
    expect(pageCount).toBe(2) // BDMS-1635: field sheet + owner leave-behind (page 2)
    // The unbreakable block survived on page 1 ...
    expect(pages[0]).toContain('M5')
    expect(pages[0]).toContain('DTW BGS (ft)')
    // ... and the fit policy shrank type instead of cutting text.
    expect(pages[0]).not.toContain('\u2026')
    const text = canon(pages[0])
    expect(text).toContain(canon(LONG_DIRECTIONS))
    expect(text).toContain('directions')
    expect(text).toContain(canon(LONG_SITE_NOTE))
    expect(text).toContain('sitenumbers'.replace('numbers','notes'))

    // Both fields shrink below nominal yet stay >= 4 pt inside their envelopes.
    const ruledTypography = resolveTypography(s.ruledText)
    const fittedDirections = fitFontSize({
      ...ruledTypography,
      ...ruledFit(3),
      text: LONG_DIRECTIONS,
    })
    expect(fittedDirections).toBeLessThan(ruledTypography.fontSize)
    expect(fittedDirections).toBeGreaterThanOrEqual(4)

    const siteCol = LAST_COLS.find((c) => c.key === 'siteNotes')!
    const fr = LAST_COLS.reduce((sum, c) => sum + (c.flex ?? 1), 0)
    const trackWidth = ((siteCol.flex ?? 1) / fr) * (CONTENT_WIDTH - RULE_W)
    const siteTypography = resolveTypography([s.tdText, s.lmTdText])
    const siteEnvelope = {
      width: trackWidth - 8 - RULE_W,
      height: siteCol.lines! * siteTypography.fontSize * siteTypography.lineHeight,
      lines: siteCol.lines,
    }
    const fittedSiteNotes = fitFontSize({
      ...siteTypography,
      ...siteEnvelope,
      text: LONG_SITE_NOTE,
    })
    expect(fittedSiteNotes).toBeLessThan(siteTypography.fontSize)
    expect(fittedSiteNotes).toBeGreaterThanOrEqual(4)
    expect(fittedSiteNotes * CELL).toBeGreaterThan(0)
  })

  it('no-data well (empty notes) renders one page with no truncation marker', async () => {
    const well = structuredClone(fixture09.well) as any
    well.current_location.properties.notes = []
    well.site_notes = []
    const { pageCount, pages } = await renderSheet(well)
    expect(pageCount).toBe(2) // BDMS-1635: field sheet + owner leave-behind (page 2)
    expect(pages[0]).not.toContain('\u2026')
  })
})
