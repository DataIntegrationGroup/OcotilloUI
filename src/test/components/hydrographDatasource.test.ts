import { describe, expect, it } from 'vitest'
import type { IHydrographOptions } from '@/interfaces/st2'
import {
  buildFieldSheetHydrographOptions,
  buildHydrographDatasource,
} from '@/pages/ocotillo/thing/hydrographDatasource'

const well = { id: 42, name: 'WL-0217 / Mesa Redonda Ranch Well 2' }

type Row = {
  observation_datetime?: string | Date | null
  value?: number | null
  depth_to_water_bgs?: number | string | null
}

/** Manual field visits in newest-first order with noise rows mixed in. */
const observations: Row[] = [
  // logger/sensor-style row: value only, no depth_to_water_bgs -> excluded
  {
    observation_datetime: '2026-05-01T08:00:00Z',
    value: 39.7,
    depth_to_water_bgs: null,
  },
  // missing datetime -> excluded
  { observation_datetime: null, depth_to_water_bgs: 41.0 },
  // non-numeric depth -> excluded (no Number() coercion of strings)
  { observation_datetime: '2025-11-02T09:30:00Z', depth_to_water_bgs: '40.2' },
  // accepted manual visits, deliberately out of order
  {
    observation_datetime: '2026-02-11T10:00:00Z',
    value: 12.5,
    depth_to_water_bgs: 38.9,
  },
  { observation_datetime: '2024-06-03T14:15:00Z', depth_to_water_bgs: 41.75 },
  { observation_datetime: '2025-08-20T09:00:00Z', depth_to_water_bgs: 40.1 },
]

describe('buildHydrographDatasource', () => {
  it('returns one scatter series sorted oldest-first, one dot per manual visit', () => {
    const sources = buildHydrographDatasource(
      well,
      observations as unknown as Parameters<typeof buildHydrographDatasource>[1]
    )

    expect(sources).toHaveLength(1)
    const [series] = sources
    expect(series.style).toBe('scatter')
    expect(series.id).toBe(42)
    expect(series.name).toBe('WL-0217 / Mesa Redonda Ranch Well 2')
    expect(series.data.map((d) => d.result)).toEqual([41.75, 40.1, 38.9])
    expect(
      series.data.map((d) => new Date(d.phenomenonTime).getTime())
    ).toEqual([
      new Date('2024-06-03T14:15:00Z').getTime(),
      new Date('2025-08-20T09:00:00Z').getTime(),
      new Date('2026-02-11T10:00:00Z').getTime(),
    ])
  })

  it('accepts only datetime + numeric depth_to_water_bgs; no interpolation or padding', () => {
    const [series] = buildHydrographDatasource(
      well,
      observations as unknown as Parameters<typeof buildHydrographDatasource>[1]
    )
    // 3 accepted rows -> exactly 3 points; string depths and value-only rows dropped
    expect(series.data).toHaveLength(3)
    for (const point of series.data) {
      expect(typeof point.result).toBe('number')
      expect(point.phenomenonTime).toBeTruthy()
    }
  })

  it('never adds a logger/sensor trace or second series', () => {
    const sources = buildHydrographDatasource(
      well,
      observations as unknown as Parameters<typeof buildHydrographDatasource>[1]
    )
    expect(sources.filter((s) => s.style !== 'scatter')).toHaveLength(0)
    // value-only (logger) rows contribute nothing anywhere
    expect(
      sources
        .flatMap((s) => s.data)
        .some((d) => d.result === 39.7 || d.result === 12.5)
    ).toBe(false)
  })

  it('is safe for null/empty input and falls back well naming', () => {
    expect(buildHydrographDatasource(well, [])).toEqual([])
    expect(buildHydrographDatasource(well, null)).toEqual([])
    expect(buildHydrographDatasource(well, undefined)).toEqual([])
    expect(
      buildHydrographDatasource(well, [
        {
          observation_datetime: '2024-01-01T00:00:00Z',
          depth_to_water_bgs: null,
        },
      ])
    ).toEqual([])

    const fallback = buildHydrographDatasource(null, [
      {
        observation_datetime: new Date('2024-01-01T00:00:00Z'),
        depth_to_water_bgs: 12.3,
      },
    ])
    expect(fallback).toHaveLength(1)
    expect(fallback[0].id).toBe(0)
    expect(fallback[0].name).toBe('Depth to Water')
  })
})

describe('buildFieldSheetHydrographOptions', () => {
  it('copies only the six print flags and never sets right padding', () => {
    const defaults: Partial<IHydrographOptions> & {
      rightPaddingPercent?: number
    } = {
      useNormalization: true,
      useElevation: false,
      useCompact: true,
      dataZoom: 'latest',
      showToolbox: false,
      invertYAxis: true,
      rightPaddingPercent: 25, // must NOT leak through
    }
    const options = buildFieldSheetHydrographOptions(defaults)

    expect(options).toEqual({
      useNormalization: true,
      useElevation: false,
      useCompact: true,
      dataZoom: 'latest',
      showToolbox: false,
      invertYAxis: true,
    })
    expect('rightPaddingPercent' in options).toBe(false)
  })

  it('is safe for empty defaults (all fields undefined, no padding key)', () => {
    const options = buildFieldSheetHydrographOptions({})
    expect(Object.values(options)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ])
    expect(options.rightPaddingPercent).toBeUndefined()
  })
})
