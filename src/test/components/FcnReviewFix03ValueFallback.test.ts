/**
 * BDMS-1634 PR #443 — Copilot review fix 03 (review 6378287350, comment
 * 4951605276): a legacy groundwater observation can retain the measured
 * below-MP `value` while both derived fields are null and its status is empty.
 * dtwBelowMp falls back to that value for identified groundwater observations
 * (mirroring toWaterLevelReadings), without admitting chemistry values or
 * turning dry status-only rows into numeric ones.
 */
import { describe, expect, it } from 'vitest'
import { buildFieldSheetModel } from '@/components/pdf/fieldCompilation/model/buildFieldSheetModel'
import {
  dtwBelowMp,
  isGroundwaterObservation,
} from '@/components/pdf/fieldCompilation/model/format'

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

const identified = {
  parameter: { id: 3, parameter_name: 'groundwater level' },
}

describe('dtwBelowMp legacy value fallback', () => {
  it('falls back to the recorded value for a nested-parameter groundwater reading', () => {
    const o = reading('2019-04-09', {
      ...identified,
      value: 41.62,
      depth_to_water_bgs: null,
      measuring_point_height: null,
      level_status: null,
    })
    expect(dtwBelowMp(o as any)).toBe(41.62)
  })

  it('falls back for a flat parameter_name groundwater reading (legacy rows)', () => {
    const o = reading('2019-04-09', {
      parameter_name: 'groundwater level',
      value: 40.75,
      depth_to_water_bgs: null,
      measuring_point_height: null,
      level_status: null,
    })
    expect(dtwBelowMp(o as any)).toBe(40.75)
  })

  it('falls back for an identified reading via observed_property', () => {
    const o = reading('2019-04-09', {
      observed_property: 'groundwater level',
      value: 38.9,
      depth_to_water_bgs: null,
      measuring_point_height: null,
      level_status: null,
    })
    expect(dtwBelowMp(o as any)).toBe(38.9)
  })

  it('does not admit chemistry values', () => {
    // Fixture 08 shape: pH 7.4 with a flat parameter_name 'pH'.
    const o = reading('2026-10-21', { value: 7.4, parameter_name: 'pH' })
    expect(dtwBelowMp(o as any)).toBeNull()
    expect(isGroundwaterObservation(o as any)).toBe(false)
  })

  it('does not turn a dry status-only row into a numeric one', () => {
    const o = reading('2024-03-12', {
      ...identified,
      value: null,
      groundwater_level_reason: '  Dry ',
      depth_to_water_bgs: null,
    })
    expect(dtwBelowMp(o as any)).toBeNull()
  })

  it('keeps the derived-field behavior when depth and measuring point are present', () => {
    const o = reading('2024-01-10', {
      ...identified,
      value: 99.99, // must not win over a complete derived reading
      depth_to_water_bgs: 39.52,
      measuring_point_height: 2.1,
    })
    expect(dtwBelowMp(o as any)).toBeCloseTo(41.62)
  })

  it('leaves an unidentifiable value-only row at null', () => {
    const o = reading('2019-04-09', { value: 12.3 })
    expect(dtwBelowMp(o as any)).toBeNull()
    expect(isGroundwaterObservation(o as any)).toBe(false)
  })
})

describe('buildFieldSheetModel keeps identified legacy groundwater rows', () => {
  it('prints the fallback DTW and Previous for an empty-status reading', () => {
    const legacy = reading('2026-10-21', { ...identified, value: 40.75 })
    const complete = reading('2026-10-01', {
      ...identified,
      value: 41.28,
      depth_to_water_bgs: 39.18,
      measuring_point_height: 2.1,
      groundwater_level_reason: 'Water level not affected',
    })
    const m = model([complete, legacy])
    expect(m.lastRows.map((r) => [r.date, r.dtw, r.status])).toEqual([
      ['10/21/2026', '40.75', ''],
      ['10/01/2026', '41.28', 'Water level not affected'],
    ])
    expect(m.previous).toBe(
      'Previous DTW Below MP: 40.75 ft (10/21/2026)'
    )
  })

  it('still drops chemistry-only rows and keeps dry rows blank', () => {
    const chemistry = reading('2026-10-21', { value: 7.4, parameter_name: 'pH' })
    const dry = reading('2024-03-12', {
      ...identified,
      groundwater_level_reason: 'Dry',
      depth_to_water_bgs: null,
    })
    const m = model([chemistry, dry])
    expect(m.lastRows.map((r) => [r.date, r.dtw, r.status])).toEqual([
      ['03/12/2024', '', 'Dry'],
    ])
  })

  it('prints nothing for no-data boundaries', () => {
    const m = model([])
    expect(m.lastRows).toEqual([])
    expect(m.previous).toBe('')
  })
})
