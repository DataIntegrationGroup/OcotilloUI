/**
 * BDMS-1634 / PR #443 fix 04 (Copilot review 6378287350, comment 4951605444):
 * the batch loader must pick sample IDs from the same water-level readings
 * (filtered + newest-first) that fill the model's lastRows, so a newer empty
 * chemistry observation can't push an older reading's method/staff lookup out
 * and print blank cells.
 */
import { describe, expect, it } from 'vitest'
import {
  buildFieldSheetModel,
  waterLevelReadings,
} from '@/components/pdf/fieldCompilation/model/buildFieldSheetModel'
import type { IObservation, IWell } from '@/interfaces/ocotillo'

const makeObservation = (
  o: Record<string, unknown>
): Partial<IObservation> => o as never

// Newest-first raw feed mixing chemistry (no depth/status) with water-level rows.
const chemNewest = makeObservation({
  sample_id: 101,
  observation_datetime: '2026-06-02T00:00:00Z',
  groundwater_level_reason: '',
  level_status: null,
})
const wlMiddle = makeObservation({
  sample_id: 102,
  observation_datetime: '2026-05-15T00:00:00Z',
  depth_to_water_bgs: 120,
  measuring_point_height: 3,
})
const wlOldestDry = makeObservation({
  sample_id: 103,
  observation_datetime: '2026-04-01T00:00:00Z',
  level_status: 'Dry',
})
// No datetime: never sortable/selectable, even if it "looks" like a reading.
const noDatetime = makeObservation({
  sample_id: 104,
  observation_datetime: null,
  depth_to_water_bgs: 50,
  measuring_point_height: 2,
})

const mixedObservations = [wlOldestDry, chemNewest, wlMiddle, noDatetime]

/** The fetchBundle sampleIds expression after fix 04. */
const selectSampleIds = (observations: Parameters<typeof waterLevelReadings>[0]) =>
  Array.from(
    new Set(
      waterLevelReadings(observations)
        .slice(0, 2)
        .map((observation) => observation.sample_id)
        .filter((sampleId): sampleId is number => typeof sampleId === 'number')
    )
  )

const makeWell = (): IWell =>
  ({ id: 1, name: 'Well-1', thing_type: 'water-well' }) as unknown as IWell

describe('waterLevelReadings (shared model/batch ordering)', () => {
  it('drops chemistry rows and rows without a datetime, newest first', () => {
    expect(waterLevelReadings(mixedObservations)).toEqual([wlMiddle, wlOldestDry])
  })

  it('keeps dry readings (status only, no depth)', () => {
    const dryOnly = [makeObservation({ sample_id: 1, observation_datetime: '2026-01-01T00:00:00Z', level_status: 'Dry' })]
    expect(waterLevelReadings(dryOnly)).toEqual(dryOnly)
  })

  it('returns [] for no data and for chemistry-only feeds (boundaries)', () => {
    expect(waterLevelReadings([])).toEqual([])
    expect(waterLevelReadings([chemNewest, chemNewest])).toEqual([])
    expect(waterLevelReadings([noDatetime])).toEqual([])
  })

  it('does not mutate the input ordering', () => {
    const feed = [...mixedObservations]
    waterLevelReadings(feed)
    expect(feed).toEqual(mixedObservations)
  })
})

describe('fix-04 sampleIds selection', () => {
  it('selects from the filtered readings, skipping empty chemistry rows', () => {
    // Old logic would pick the two newest raw observations: [chemNewest(101), wlMiddle(102)]
    // leaving wlOldestDry's row without a method/staff lookup.
    expect(selectSampleIds(mixedObservations)).toEqual([102, 103])
  })

  it('ignores rows without sample_id and deduplicates shared sample IDs', () => {
    const same = makeObservation({ observation_datetime: '2026-02-01T00:00:00Z', depth_to_water_bgs: 1, measuring_point_height: 1 })
    expect(selectSampleIds([same])).toEqual([])
    expect(
      selectSampleIds([
        { ...wlMiddle },
        makeObservation({ sample_id: 102, observation_datetime: '2026-03-01T00:00:00Z', level_status: 'Dry' }),
      ])
    ).toEqual([102])
  })

  it('returns [] when no water-level readings exist (boundaries)', () => {
    expect(selectSampleIds([])).toEqual([])
    expect(selectSampleIds([chemNewest])).toEqual([])
  })
})

describe('model consistency with the shared ordering', () => {
  it("buildFieldSheetModel fills method/staff for exactly the selected samples", () => {
    const sampleIds = selectSampleIds(mixedObservations)
    const sampleMethodsBySampleId: Record<number, string> = {
      [sampleIds[0]!]: 'Air percussion',
      [sampleIds[1]!]: 'Bail',
      101: 'Chemistry', // must never be consulted for printed rows
    }
    const sampleContactsBySampleId = Object.fromEntries(
      sampleIds.map((id) => [
        String(id),
        {
          id,
          name: `Staff-${id}`,
          created_at: new Date('2026-01-01T00:00:00Z'),
          release_status: 'public',
          role: 'Field Staff',
        } as any,
      ])
    )
    const model = buildFieldSheetModel({
      well: makeWell(),
      contacts: [],
      assets: [],
      observations: mixedObservations,
      sensorDeployments: [],
      sampleMethodsBySampleId,
      sampleContactsBySampleId,
      includeConfidentialContacts: false,
      printedAt: new Date('2026-12-16T00:00:00Z'),
    })
    expect(model.lastRows).toHaveLength(2)
    expect(model.lastRows[0]!.method).toBe('Air percussion')
    expect(model.lastRows[1]!.method).toBe('Bail')
    expect(model.lastRows[0]!.staff).toBe('Staff-102')
    expect(model.lastRows[1]!.staff).toBe('Staff-103')
  })

  it('prints blank lookups when a reading has no sample_id (boundary)', () => {
    const model = buildFieldSheetModel({
      well: makeWell(),
      contacts: [],
      assets: [],
      observations: [makeObservation({ observation_datetime: '2026-01-01T00:00:00Z', depth_to_water_bgs: 5, measuring_point_height: 1 })],
      sensorDeployments: [],
      sampleMethodsBySampleId: {},
      includeConfidentialContacts: false,
      printedAt: new Date('2026-12-16T00:00:00Z'),
    })
    expect(model.lastRows).toHaveLength(1)
    expect(model.lastRows[0]!.method).toBe('')
    expect(model.lastRows[0]!.staff).toBe('')
  })
})
