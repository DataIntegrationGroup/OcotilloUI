/**
 * BDMS-1634 PR #443 Copilot fix 05 (comment 4951605517): the recording
 * interval label. Non-hour units must NOT print "Rec Interval (hr)" with a
 * source display value ("REC INTERVAL (HR) 15 minute"); the hour label only
 * applies to truly hourly values, otherwise the generic "Rec Interval" label
 * prints the source display unchanged. Hourly path and fact omission are
 * unchanged.
 */
import { describe, expect, it } from 'vitest'
import { buildFieldSheetModel } from '@/components/pdf/fieldCompilation/model/buildFieldSheetModel'
import type { SensorDeploymentRow } from '@/utils/SensorDeploymentRows'

const well = {
  id: 7,
  name: 'WELL-0007',
  alternate_ids: [],
  current_location: { properties: {} },
  site_notes: [],
  notes: [],
} as any

const deployment = (extra: Partial<SensorDeploymentRow>) =>
  ({
    isUnattached: false,
    datetime_removed: null,
    sensor_type: 'Acoustic Sounder',
    sensor_name: 'Sounder 1',
    sensor_model: 'Wellntel Home Static North',
    serial_no: 'SN-1',
    hanging_cable_length: '1.67',
    datetime_installed: '2020-06-10T00:00:00Z',
    notes: null,
    ...extra,
  }) as unknown as SensorDeploymentRow

const model = (sensorDeployments: SensorDeploymentRow[]) =>
  buildFieldSheetModel({
    well,
    contacts: [],
    assets: [],
    observations: [],
    sensorDeployments,
    sampleMethodsBySampleId: {},
    includeConfidentialContacts: true,
  })

const recIntervalFact = (row: SensorDeploymentRow) => {
  const [item] = model([deployment(row)]).equipment
  return item.facts.find((f) => f[0] === 'Rec Interval (hr)' || f[0] === 'Rec Interval') ?? null
}

describe('rec interval label (Copilot 4951605517)', () => {
  it('non-hour units print the source display under generic Rec Interval', () => {
    const row = deployment({
      recording_interval: 15,
      recording_interval_units: 'minute',
      recording_interval_display: '15 minute',
    })
    expect(recIntervalFact(row)).toEqual(['Rec Interval', '15 minute'])
  })

  it('non-hour units with minutes plural / mixed case keep source display', () => {
    expect(
      recIntervalFact({
        recording_interval: 30,
        recording_interval_units: ' MINUTES ',
        recording_interval_display: '30 min',
      } as SensorDeploymentRow)
    ).toEqual(['Rec Interval', '30 min'])
  })

  it('hourly units keep the hour label and bare number (unchanged path)', () => {
    expect(
      recIntervalFact({
        recording_interval: 8,
        recording_interval_units: 'hour',
        recording_interval_display: '8 hour',
      } as SensorDeploymentRow)
    ).toEqual(['Rec Interval (hr)', '8'])
    for (const units of ['hour', 'hrs', 'hours', 'HOURS', 'hr']) {
      expect(
        recIntervalFact({
          recording_interval: 2,
          recording_interval_units: units,
          recording_interval_display: '2 hour',
        } as SensorDeploymentRow)
      ).toEqual(['Rec Interval (hr)', '2'])
    }
  })

  it('bare \'h\' never matched the hour regex — source display under generic label', () => {
    // Pre-existing recIntervalHours boundary: /^h(ou)?rs?|^hours?$/i does not
    // match a lone 'h', so the row prints its source display unchanged.
    expect(
      recIntervalFact({
        recording_interval: 1,
        recording_interval_units: 'h',
        recording_interval_display: '1 h',
      } as SensorDeploymentRow)
    ).toEqual(['Rec Interval', '1 h'])
  })

  it('hourly unit with no interval value falls back to display under generic label', () => {
    expect(
      recIntervalFact({
        recording_interval: null,
        recording_interval_units: 'hr',
        recording_interval_display: 'every 4 hours',
      } as SensorDeploymentRow)
    ).toEqual(['Rec Interval', 'every 4 hours'])
  })

  it('missing interval data omits the fact entirely (no label, no value)', () => {
    const item = model([deployment({})]).equipment[0]
    expect(item.facts.some((f) => f[0].startsWith('Rec Interval'))).toBe(false)
    // Display present but units missing: generic label with the source display.
    expect(
      recIntervalFact({ recording_interval_display: '15 minute' } as SensorDeploymentRow)
    ).toEqual(['Rec Interval', '15 minute'])
  })

  it('dash display prints blank (omitted, never a dash)', () => {
    const item = model(
      [deployment({ recording_interval_units: 'minute', recording_interval_display: '-' })]
    ).equipment[0]
    expect(item.facts.some((f) => f[0].startsWith('Rec Interval'))).toBe(false)
  })
})
