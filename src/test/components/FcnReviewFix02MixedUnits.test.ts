/**
 * BDMS-1634 / Copilot 4951605163: the Last Measurements column mixes units —
 * the newest reading's normalized unit must label and convert every printed row.
 */
import { describe, expect, it } from 'vitest'
import { buildFieldSheetModel } from '@/components/pdf/fieldCompilation/model/buildFieldSheetModel'
import {
  convertLengthUnit,
  depthCellText,
  dtwBelowMp,
} from '@/components/pdf/fieldCompilation/model/format'

const well = {
  id: 7,
  name: 'WELL-0007',
  alternate_ids: [],
  current_location: { properties: {} },
  site_notes: [],
  notes: [],
} as any

const model = (observations: any[]) =>
  buildFieldSheetModel({
    well,
    contacts: [],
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

describe('BDMS-1634 · mixed-unit Last Measurements', () => {
  it('converts an older feet row into the newest metres reading', () => {
    const newest = reading('2026-10-12', { depth_to_water_bgs: 5.5, measuring_point_height: 0.3, unit: 'm' })
    const older = reading('2024-01-10', { depth_to_water_bgs: 100, measuring_point_height: 0, unit: 'ft' })
    const m = model([older, newest])
    expect(m.depthUnit).toBe('m')
    // 100 ft = 30.48 m exactly; the metres row is unchanged (5.80)
    expect(m.lastRows.map((r) => r.dtw)).toEqual(['5.80', '30.48'])
    expect(m.previous).toBe('Previous DTW Below MP: 5.80 m (10/12/2026)')
  })

  it('converts an older metres row into the newest feet reading (reverse)', () => {
    const newest = reading('2026-10-12', { depth_to_water_bgs: 200, measuring_point_height: 0, unit: 'ft' })
    const older = reading('2024-01-10', { depth_to_water_bgs: 10, measuring_point_height: 0, unit: 'm' })
    const m = model([older, newest])
    expect(m.depthUnit).toBe('ft')
    // 10 m / 0.3048 = 32.808... ft -> 2 decimals
    expect(m.lastRows.map((r) => r.dtw)).toEqual(['200.00', '32.81'])
  })

  it('leaves same-unit rows identical (no conversion, no reformat)', () => {
    const newest = reading('2026-10-12', { depth_to_water_bgs: 39.52, measuring_point_height: 2.1, unit: 'ft' })
    const older = reading('2024-01-10', { depth_to_water_bgs: 39.52, measuring_point_height: 2.1, unit: 'ftbgs' })
    const m = model([older, newest])
    expect(m.lastRows.map((r) => r.dtw)).toEqual(['41.62', '41.62'])
    expect(m.depthUnit).toBe('ft')
  })

  it('prints the explicit source unit for unsupported pairs; nulls stay blank', () => {
    const newest = reading('2026-10-12', { depth_to_water_bgs: 5.5, measuring_point_height: 0.3, unit: 'm' })
    const cmRow = reading('2024-01-10', { depth_to_water_bgs: 50, measuring_point_height: 0, unit: 'cm' })
    const dry = reading('2023-06-01', { groundwater_level_reason: 'Dry', depth_to_water_bgs: null })
    const m = model([dry, cmRow, newest])
    expect(m.lastRows.map((r) => r.dtw)).toEqual(['5.80', '50.00 cm'])
  })

  it('prints unknown or empty units as bare values (no unit to print)', () => {
    const newest = reading('2026-10-12', { depth_to_water_bgs: 5.5, measuring_point_height: 0.3, unit: 'm' })
    const weird = reading('2025-12-01', { depth_to_water_bgs: 12, measuring_point_height: 0, unit: 'par.sh' })
    const blank = reading('2024-06-01', { depth_to_water_bgs: 7, measuring_point_height: 0 })
    expect(model([weird, blank, newest]).lastRows.map((r) => r.dtw)).toEqual(['5.80', '12.00 par.sh'])
    const swapped = reading('2026-09-01', { depth_to_water_bgs: 7, measuring_point_height: 0 })
    expect(model([blank, weird, newest]).lastRows.map((r) => r.dtw)).toEqual(['5.80', '12.00 par.sh'])
    expect(model([swapped, weird, newest]).lastRows.map((r) => r.dtw)).toEqual(['5.80', '7.00'])
  })

  it('depthCellText covers conversion, unsupported pairs and unknown units', () => {
    expect(depthCellText(100, 'ft', 'm')).toBe('30.48')
    expect(depthCellText(50, 'cm', 'm')).toBe('50.00 cm')
    expect(depthCellText(12, 'par.sh', 'm')).toBe('12.00 par.sh')
    expect(depthCellText(7, null, 'ft')).toBe('7.00')
    expect(depthCellText(null, 'cm', 'm')).toBe('')
  })

  it('keeps the no-data boundary: empty observations and unit fallback to ft', () => {
    const m = model([])
    expect(m.lastRows).toEqual([])
    expect(m.previous).toBe('')
    expect(m.depthUnit).toBe('ft')
  })

  it('convertLengthUnit converts exactly between normalized length units only', () => {
    expect(convertLengthUnit(100, 'ft', 'm')).toBeCloseTo(30.48, 10)
    expect(convertLengthUnit(0.3048, 'm', 'ft')).toBeCloseTo(1, 10)
    expect(convertLengthUnit(5, 'ft', 'ft')).toBe(5)
    expect(convertLengthUnit(5, 'cm', 'ft')).toBe(5) // unsupported pair: unchanged
    expect(convertLengthUnit(null, 'ft', 'm')).toBeNull()
    expect(dtwBelowMp({ depth_to_water_bgs: 100, measuring_point_height: 0 } as any)).toBe(100)
  })
})
