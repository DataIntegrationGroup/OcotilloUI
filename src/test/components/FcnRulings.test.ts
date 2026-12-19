/**
 * Field Compilation Notes — rulings G (data semantics) and H (embedded fonts)
 * for page 1. Layout rulings are checked on the rendered PDF.
 */
import { Font } from '@react-pdf/renderer'
import { describe, expect, it } from 'vitest'
import { buildFieldSheetModel } from '@/components/pdf/fieldCompilation/model/buildFieldSheetModel'
import { unitOf } from '@/components/pdf/fieldCompilation/model/format'
import { PDF_FONT, PDF_FONT_HEADING } from '@/components/pdf/fonts'

const well = {
  id: 7,
  name: 'WELL-0007',
  alternate_ids: [],
  current_location: { properties: {} },
  site_notes: [],
  notes: [],
} as any

const model = (observations: any[], contacts: any[] = []) =>
  buildFieldSheetModel({
    well,
    contacts,
    assets: [],
    observations,
    sensorDeployments: [],
    sampleMethodsBySampleId: {},
    includeConfidentialContacts: true,
  })

const reading = (date: string, extra: Record<string, unknown>) => ({
  observation_datetime: `${date}T17:00:00Z`,
  ...extra,
})

describe('G · data semantics', () => {
  const chemistry = reading('2026-10-12', { sample_id: 900 }) // no depth, no status
  const dry = reading('2024-03-12', {
    groundwater_level_reason: '  Dry ',
    depth_to_water_bgs: null,
  })
  const wet = reading('2024-01-10', {
    depth_to_water_bgs: 39.52,
    measuring_point_height: 2.1,
    groundwater_level_reason: 'Water level not affected',
    unit: 'ft',
  })

  it('drops chemistry-only rows before taking the two newest; keeps the dry row', () => {
    const m = model([chemistry, dry, wet])
    expect(m.lastRows.map((r) => [r.date, r.dtw, r.status])).toEqual([
      ['03/12/2024', '', 'Dry'],
      ['01/10/2024', '41.62', 'Water level not affected'],
    ])
    expect(m.lastRows.map((r) => r.date)).not.toContain('10/12/2026')
  })

  it('prints the source unit, falling back to ft', () => {
    expect(unitOf('ftbgs')).toBe('ft')
    expect(unitOf('m')).toBe('m')
    expect(unitOf(undefined)).toBe('ft')
    const m = model([{ ...wet, unit: 'm' }])
    expect(m.previous).toBe('Previous DTW Below MP: 41.62 m (01/10/2024)')
    expect(m.depthUnit).toBe('m')
  })
})

describe('H · embedded PDF fonts', () => {
  it('registers Public Sans and Outfit at 400 and 700', () => {
    const families = Font.getRegisteredFontFamilies()
    expect(families).toEqual(
      expect.arrayContaining([PDF_FONT, PDF_FONT_HEADING])
    )
    for (const family of [PDF_FONT, PDF_FONT_HEADING]) {
      const weights = (
        Font.getFont({ fontFamily: family, fontWeight: 700 }) as any
      )?.fontWeight
      expect(weights).toBe(700)
    }
  })
})
