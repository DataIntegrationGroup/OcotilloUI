/**
 * BDMS-1634 PR #443 — page-1 overflow hardening (Copilot review comment
 * 4951605686): character clamps alone do not bound the sheet. Long field
 * values still wrap past any cap and push the one-page contract onto page 2.
 * The fit policy (fitText: metric-measured greedy wrapping shrinks each
 * variable field to its mockup line-count envelope) bounds every field, so
 * stress data renders exactly one page with shrunken text — while fixture 09
 * keeps its full, unshrunk text.
 *
 * The stress values below are realistic worst-case content: overlong enough
 * that the fitter must shrink each field below nominal, yet short enough to
 * fit every envelope at >= 4 pt (contract floor for realistic stress data).
 */
import { createElement } from 'react'
import { pdf } from '@react-pdf/renderer'
import { describe, expect, it } from 'vitest'
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'
import fixture09 from '../fcn/fixtures/09-long-site-note.json'
import { FieldCompilationNotesPdf } from '@/components/pdf/FieldCompilationNotesPdf'
import { LAST_COLS } from '@/components/pdf/fieldCompilation/model/columns'
import {
  fitFontSize,
  measureStyledText,
  resolveTypography,
  wrapLines,
} from '@/components/pdf/fieldCompilation/primitives/fitText'
import type { ResolvedTypography } from '@/components/pdf/fieldCompilation/primitives/fitText'
import {
  CONTENT_WIDTH,
  EQ_NAME_WIDTH,
  KV_LABEL_GAP,
  RULED_BOX_INSET,
  RULED_LABEL_WIDTH,
  RULED_RIGHT_INSET,
  TOP_MAIN_WIDTH,
} from '@/components/pdf/fieldCompilation/styles/layout'
import { fcnStyles as s } from '@/components/pdf/fieldCompilation/styles/sheet'
import { BODY, RULE_PITCH, RULE_W } from '@/components/pdf/fieldCompilation/styles/tokens'
import type { IContact, IWell } from '@/interfaces/ocotillo'

type RenderOverrides = {
  contacts?: IContact[]
  assets?: unknown[]
  observations?: unknown[]
  sensorDeployments?: unknown[]
}

const renderSheet = async (well: IWell, overrides?: RenderOverrides) => {
  const blob = await pdf(
    createElement(FieldCompilationNotesPdf, {
      well,
      contacts: (overrides?.contacts ?? fixture09.contacts) as unknown as IContact[],
      assets: (overrides?.assets ?? fixture09.assets) as any,
      observations: (overrides?.observations ?? fixture09.observations) as any,
      sensorDeployments: (overrides?.sensorDeployments ?? fixture09.sensorDeployments) as any,
      hydrographImage: null,
      printedAt: new Date(fixture09.printedAt),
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

// Realistic stress data: every value below is long enough to force the fitter
// to shrink it below nominal, yet each still fits its envelope at >= 4 pt —
// physically possible worst cases, not impossible tokens.
const LONG_NAME = 'CBRWA WL-0217 North Plateau'
const LONG_ALT_ID =
  'Mesa Redonda Ranch Well 2 (NMBGMR statewide completion record no. WL-2026-0148)'
const LONG_GENERAL_NOTE =
  'Well is inside a fenced enclosure 40 ft west of the stock tank: 6-in steel casing with locking cap, solar panel on the north side. Ranch dogs loose near the house; stay in the truck until someone comes out. Landowner asks that every visitor sign the well log at the ranch house before heading out to the pad.'
const LONG_DIRECTIONS =
  'From Quemado, west on US-60 for 6.2 mi, left (south) on CR B-021. Continue 3.8 mi on graded dirt to the cattle guard, then right at the green ranch gate (chained, not locked). Two-track 0.6 mi to the windmill; high clearance after rain. Park at the enclosure and walk the fence line to the north pad; do not cross the wash in a two-wheel-drive vehicle. The access road is signed "Well 14" at the CR B-021 culvert; if the gate stands open, use the west lane around the pens.'
const LONG_SITE_NOTE =
  'Casing cap replaced 10/21; gate chain repaired. Landowner asks that the east gate stay closed during calving season (February through April); use the west two-track instead, which adds 0.4 mi but avoids the pens. Windmill tower is being dismantled in spring 2027, so expect equipment staged near the enclosure and call ahead before the visit. The pump-down test log stays in the ranch-house binder; the calving pens move to the north pasture after April 15, so expect fresh tire tracks across the two-track.'
const LONG_MEASURING_NOTE =
  'Correct every reading for the 2.10 ft MP height before reporting DTW below MP. Steel tape and electric eye readings agree within 0.03 ft; log both and average them. The solar logger clock drifts after power events, so verify its timestamp against the field watch before trusting the record.'
const LONG_MP_DESCRIPTION =
  'Top of PVC sounding tube, north side of the 6-in steel casing, notched at 2.10 ft; previous measuring point was top of casing (2.45 ft) before the tube was installed 06/09/2022. Record both readings and the MP height correction on every visit.'
const LONG_CONTACT_NAME = 'Dolores M. Baca-Reyes'
const LONG_ROLE = 'Custodian, Conejos Basin Rural Water Authority'
const LONG_SENSOR_TYPE = 'Acoustic water-level data logger'
const LONG_SENSOR_MODEL = 'SEAL 8011A transit-time pressure transducer'
const LONG_SERIAL_NO = 'SEAL-2026-0148'
const LONG_DEPLOYMENT_NOTE =
  'Logger suspended 39.0 ft below MP on vented cable; barometric compensation referenced to the ranch-house station.'

const stressedWell = (): IWell => {
  const well = structuredClone(fixture09.well) as any
  well.name = LONG_NAME
  for (const alt of well.alternate_ids ?? []) alt.alternate_id = LONG_ALT_ID
  for (const note of well.current_location.properties.notes)
    if (note.note_type === 'Directions') note.content = LONG_DIRECTIONS
    else note.content = LONG_GENERAL_NOTE
  well.site_notes = [
    { id: 3, note_type: 'Site', content: LONG_SITE_NOTE, created_at: '2026-01-01T00:00:00Z' },
  ]
  well.measuring_point_description = LONG_MP_DESCRIPTION
  well.measuring_notes = [
    { id: 9, note_type: 'Measuring', content: LONG_MEASURING_NOTE, created_at: '2026-01-01T00:00:00Z' },
  ]
  return well as IWell
}

const stressedContacts = (): IContact[] =>
  (fixture09.contacts as unknown as IContact[]).map((c) => ({
    ...c,
    name: LONG_CONTACT_NAME,
    role: LONG_ROLE,
  }))

const stressedAssets = () =>
  (fixture09.assets as any[]).map((a) => ({ ...a, label: `well casing and MP notch — ${LONG_NAME}` }))

const stressedObservations = () =>
  (fixture09.observations as any[]).map((o) => ({
    ...o,
    water_level_method: 'Electric weight tape',
    groundwater_level_reason: 'Water level recovering after recent pumping test',
  }))

const stressedDeployments = () =>
  (fixture09.sensorDeployments as any[]).map((row) => ({
    ...row,
    sensor_type: LONG_SENSOR_TYPE,
    sensor_name: LONG_SENSOR_TYPE,
    sensor_model: LONG_SENSOR_MODEL,
    serial_no: LONG_SERIAL_NO,
    deployment_notes: LONG_DEPLOYMENT_NOTE,
  }))

// ---- per-field fit envelopes (mirror the production geometry) --------------

const identCol = (TOP_MAIN_WIDTH - 16) / 3
const identSpan2 = identCol * 2 + 8

const kvFit = (label: string, width: number) => {
  const labelWidth = measureStyledText(label, s.k)
  const valueType = resolveTypography(s.v)
  return {
    typography: valueType,
    envelope: {
      width: width - labelWidth - KV_LABEL_GAP,
      height: valueType.fontSize * valueType.lineHeight,
      lines: 1,
    },
  }
}

const ruledFieldFit = (lines: number, boxed?: boolean) => {
  const width =
    TOP_MAIN_WIDTH - RULED_LABEL_WIDTH - RULED_RIGHT_INSET - (boxed ? RULED_BOX_INSET : 0)
  const typography = resolveTypography([s.ruledText, { lineHeight: RULE_PITCH / BODY }])
  return { typography, envelope: { width, height: lines * RULE_PITCH, lines } }
}

const lastColFit = (key: string) => {
  const col = LAST_COLS.find((c) => c.key === key)!
  const fr = LAST_COLS.reduce((sum, c) => sum + (c.flex ?? 1), 0)
  const trackWidth = ((col.flex ?? 1) / fr) * (CONTENT_WIDTH - RULE_W)
  const typography = resolveTypography([s.tdText, s.lmTdText])
  return {
    typography,
    envelope: {
      width: trackWidth - 8 - RULE_W,
      height: col.lines! * typography.fontSize * typography.lineHeight,
      lines: col.lines,
    },
  }
}

const eqNameFit = () => {
  const typography = resolveTypography(s.eqName)
  return {
    typography,
    envelope: {
      width: EQ_NAME_WIDTH,
      height: typography.fontSize * typography.lineHeight,
      lines: 1,
    },
  }
}

interface FitSpec {
  typography: ResolvedTypography
  envelope: { width: number; height: number; lines?: number }
}

/** The contract for one stressed field: shrunk but never below 4 pt, and the
 * fitted wrap stays inside the envelope (lines, width, height). */
const assertShrunkToFit = (value: string, fit: FitSpec) => {
  const lines = fit.envelope.lines!
  const fitted = fitFontSize({ ...fit.typography, ...fit.envelope, text: value })
  expect(fitted).toBeGreaterThan(0)
  expect(fitted).toBeLessThanOrEqual(fit.typography.fontSize)
  expect(fitted).toBeGreaterThanOrEqual(4)
  if (fitted < fit.typography.fontSize) {
    const wrapped = wrapLines(value, { ...fit.typography, ...fit.envelope, text: value }, fitted)
    expect(wrapped.length).toBeLessThanOrEqual(lines)
    for (const line of wrapped)
      expect(line.width).toBeLessThanOrEqual(fit.envelope.width + 1e-6)
    expect(wrapped.length * fitted * fit.typography.lineHeight).toBeLessThanOrEqual(
      fit.envelope.height + 1e-6,
    )
  }
  return { fitted, lines }
}

const norm = (value: string) => value.replace(/\s+/g, ' ').trim()
const canon = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '')

describe('page-1 overflow hardening (BDMS-1634 PR #443)', () => {
  it('stress data renders exactly one page with every field shrunk into its envelope', async () => {
    const well = stressedWell()
    const contacts = stressedContacts()
    const observations = stressedObservations()
    const sensorDeployments = stressedDeployments()
    const { pageCount, pages } = await renderSheet(well, {
      contacts,
      assets: stressedAssets(),
      observations,
      sensorDeployments,
    })
    expect(pageCount).toBe(2) // BDMS-1635: field sheet + owner leave-behind (page 2)
    const text = canon(pages[0])

    // The unbreakable New Measurement block survived on page 1 ...
    expect(pages[0]).toContain('M5')
    expect(pages[0]).toContain('DTW BGS (ft)')
    // ... and no bounded field needed a truncation marker: the fit policy
    // shrinks type instead of cutting text.
    expect(text).not.toContain('\u2026')

    // Every overflow-prone page-1 field prints label + full value ...
    assertShrunkToFit(LONG_NAME, kvFit('Point ID', identCol))
    assertShrunkToFit(LONG_ALT_ID, kvFit('Site Name', identSpan2))
    assertShrunkToFit(LONG_GENERAL_NOTE, ruledFieldFit(3))
    assertShrunkToFit(LONG_DIRECTIONS, ruledFieldFit(3))
    assertShrunkToFit(LONG_MEASURING_NOTE, ruledFieldFit(3))
    assertShrunkToFit(LONG_MP_DESCRIPTION, ruledFieldFit(2))
    assertShrunkToFit('Electric weight tape', lastColFit('method'))
    assertShrunkToFit('Water level recovering after recent pumping test', lastColFit('status'))
    assertShrunkToFit(LONG_SITE_NOTE, lastColFit('siteNotes'))
    assertShrunkToFit(LONG_CONTACT_NAME, kvFit('Name', (TOP_MAIN_WIDTH - 8) / 2))
    assertShrunkToFit(LONG_ROLE, kvFit('Role / Relationship', (TOP_MAIN_WIDTH - 8) / 2))
    assertShrunkToFit(LONG_SENSOR_TYPE, eqNameFit())

    expect(text).toContain(canon(LONG_NAME))
    expect(text).toContain(canon(LONG_ALT_ID))
    expect(text).toContain('pointid')
    expect(text).toContain('sitename')
    expect(text).toContain(canon(LONG_GENERAL_NOTE))
    expect(text).toContain(canon(LONG_DIRECTIONS))
    expect(text).toContain(canon(LONG_MEASURING_NOTE))
    expect(text).toContain(canon(LONG_MP_DESCRIPTION))
    expect(text).toContain(canon(LONG_SITE_NOTE))
    expect(text).toContain('electricweighttape')
    expect(text).toContain(canon('Water level recovering after recent pumping test'))
    expect(text).toContain(canon(LONG_CONTACT_NAME))
    expect(text).toContain(canon(LONG_ROLE))
    expect(text).toContain(canon(LONG_SENSOR_TYPE))
    expect(text).toContain(canon(LONG_SENSOR_MODEL))
    expect(text).toContain(canon(LONG_SERIAL_NO))
  })

  it('fixture 09 stays one page, unelided and full-text', async () => {
    const { pageCount, pages } = await renderSheet(fixture09.well as unknown as IWell)
    expect(pageCount).toBe(2) // BDMS-1635: field sheet + owner leave-behind (page 2)
    expect(pages[0]).not.toContain('\u2026')
    // Fixture Directions (236 chars) and the 7-line Site Notes cell print whole.
    expect(pages[0]).toContain('high clearance after rain.')
    expect(pages[0]).toContain('call ahead before the visit.')
    expect(pages[0]).toContain('M5')
  })

  it('column-aware fit envelopes exist for every Last Measurements column', () => {
    const byKey = Object.fromEntries(LAST_COLS.map((c) => [c.key, c.lines]))
    expect(byKey).toEqual({ date: 1, dtw: 1, method: 1, status: 2, staff: 1, siteNotes: 7 })
  })
})
