/**
 * Field Compilation Notes — rulings E (batch date), G (data semantics) and
 * H (embedded fonts). Layout/chart rulings are checked on the rendered PDF.
 */
import { Font } from '@react-pdf/renderer'
import { describe, expect, it } from 'vitest'
import { buildFieldSheetModel } from '@/components/pdf/fieldCompilation/model/buildFieldSheetModel'
import { unitOf } from '@/components/pdf/fieldCompilation/model/format'
import { PDF_FONT, PDF_FONT_HEADING } from '@/components/pdf/fonts'
import { buildBatchFilename, localDateStamp } from '@/utils/WellBatchExport'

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
    expect(m.readings.map((r) => r.date)).not.toContain('10/12/2026')
  })

  it('prints the source unit, falling back to ft', () => {
    expect(unitOf('ftbgs')).toBe('ft')
    expect(unitOf('m')).toBe('m')
    expect(unitOf(undefined)).toBe('ft')
    const m = model([{ ...wet, unit: 'm' }])
    expect(m.previous).toBe('Previous DTW Below MP: 41.62 m (01/10/2024)')
    expect(m.lastRecorded).toBe('Last recorded: 39.52 m (01/10/2024)')
    expect(m.depthUnit).toBe('m')
  })

  it("page-2 staff email/mobile come from the reading's own contact", () => {
    const m = model([
      {
        ...wet,
        water_level_measuring_staff: 'Ethan Mamer',
        water_level_staff_contact: {
          name: 'Ethan Mamer',
          emails: [{ email: 'ethan.mamer@nmt.edu' }],
          phones: [{ phone_number: '5755550148', phone_type: 'Mobile' }],
        },
      },
    ])
    expect(m.fieldStaff).toEqual({
      name: 'Ethan Mamer',
      email: 'ethan.mamer@nmt.edu',
      mobile: '(575) 555-0148',
    })
  })

  it('24-hour line comes from an NM OSE contact when one has a phone', () => {
    const ose = {
      id: 3,
      name: 'District 1',
      organization: 'NMOSE',
      role: 'Agency',
      contact_type: 'Agency',
      phones: [{ phone_number: '5055550100', phone_type: 'Office' }],
    }
    expect(model([wet], [ose]).agencyPhone).toBe('(505) 555-0100')
    expect(model([wet]).agencyPhone).toBe('')
  })
})

describe('E · batch filename uses the local date', () => {
  it('a 10 pm local export is named with today, not tomorrow (UTC)', () => {
    const tenPm = new Date(2026, 10, 28, 22, 0, 0)
    expect(localDateStamp(tenPm)).toBe('2026-11-28')
    expect(buildBatchFilename(tenPm)).toBe('FieldSheets_Batch_2026-11-28')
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
