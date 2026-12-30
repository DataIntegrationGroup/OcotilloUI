import { describe, expect, it, vi } from 'vitest'
import {
  buildFieldSheetModel,
  READINGS_ROW_LIMIT,
} from '@/components/pdf/fieldCompilation/model/buildFieldSheetModel'
import {
  buildCompilationRows,
  buildWellCompilationModel,
  FCN_HISTORY_FIELD_EVENT_LIMIT,
  fetchWellCompilationData,
  yearSpanOf,
} from '@/hooks/useWellCompilationData'

type ReadingInput = {
  id?: number
  date?: string
  depth?: number | null
  sampleId?: number
  sampleMethod?: string
  contact?: { id?: number; name?: string } | null
}

const eventFor = (
  eventDate: string,
  readings: ReadingInput[],
  eventIndex = 0
) =>
  ({
    id: eventIndex + 1,
    event_date: eventDate,
    field_activities: [
      {
        id: eventIndex + 1,
        samples: [
          {
            id: eventIndex + 1,
            sample_id: readings[0]?.sampleId,
            sample_method: readings[0]?.sampleMethod,
            contact: readings[0]?.contact,
            observations: readings.map((reading) => ({
              id: reading.id,
              observation_datetime:
                reading.date ?? `${eventDate}T17:00:00.000Z`,
              depth_to_water_bgs: reading.depth ?? null,
              groundwater_level_reason: 'Water level not affected',
            })),
          },
        ],
      },
    ],
  }) as any

describe('compilation rows ordering, dedupe and capping', () => {
  it('orders observations newest first even when events arrive oldest first', () => {
    const rows = buildCompilationRows([
      eventFor(
        '2024-01-10',
        [{ id: 1, date: '2024-01-10T17:00:00.000Z', depth: 10 }],
        0
      ),
      eventFor(
        '2026-03-04',
        [{ id: 2, date: '2026-03-04T17:00:00.000Z', depth: 8 }],
        1
      ),
      eventFor(
        '2025-06-01',
        [{ id: 3, date: '2025-06-01T17:00:00.000Z', depth: 9 }],
        2
      ),
    ])
    expect(rows.map((row) => row.id)).toEqual([2, 3, 1])
  })

  it('dedupes repeated observation ids while keeping the newest occurrence', () => {
    const rows = buildCompilationRows([
      eventFor(
        '2026-03-04',
        [{ id: 7, date: '2026-03-04T17:00:00.000Z', depth: 8 }],
        1
      ),
      eventFor(
        '2025-06-01',
        [{ id: 7, date: '2025-06-01T17:00:00.000Z', depth: 99 }],
        0
      ),
    ])
    expect(rows).toHaveLength(1)
    expect(rows[0]?.depth_to_water_bgs).toBe(8)
    expect(rows[0]?.observation_datetime).toBe('2026-03-04T17:00:00.000Z')
  })

  it('caps at the newest 25 field events before flattening observations', () => {
    const events = Array.from(
      { length: FCN_HISTORY_FIELD_EVENT_LIMIT + 5 },
      (_, index) => {
        const year = 2000 + index
        return eventFor(
          `${year}-01-15`,
          [
            {
              id: index + 1,
              date: `${year}-01-15T17:00:00.000Z`,
              depth: index + 1,
            },
          ],
          index
        )
      }
    )
    const rows = buildCompilationRows(events)
    expect(rows).toHaveLength(FCN_HISTORY_FIELD_EVENT_LIMIT)
    expect(rows[0]?.id).toBe(FCN_HISTORY_FIELD_EVENT_LIMIT + 5)
    expect(rows.at(-1)?.id).toBe(6)
  })
})

describe('chart series and year span from field events only', () => {
  const well = { id: 1636, name: 'WL-1636' } as any

  it('derives the year span from the same field-event rows as the chart', () => {
    const events = [
      eventFor('2019-05-01', [
        { id: 1, date: '2019-05-01T17:00:00.000Z', depth: 12 },
      ]),
      eventFor('2026-09-20', [
        { id: 2, date: '2026-09-20T17:00:00.000Z', depth: 9 },
      ]),
    ]
    const model = buildWellCompilationModel({
      well,
      fieldEvents: events,
      visitYear: 2026,
    })
    expect(model.rows.map((row) => row.id)).toEqual([2, 1])
    expect(model.yearSpan).toBe('2019\u20132027')
    expect(model.chartSeries).toHaveLength(1)
    expect(
      (model.chartSeries[0] as any).data.map((point: any) => point.result)
    ).toEqual([12, 9])
    expect(yearSpanOf(model.rows, 2026)).toBe('2019\u20132027')
  })

  it('keeps the printed row cap separate from chart history', () => {
    const events = Array.from({ length: 12 }, (_, index) => {
      const year = 2015 + index
      return eventFor(
        `${year}-06-15`,
        [
          {
            id: index + 1,
            date: `${year}-06-15T17:00:00.000Z`,
            depth: 10 + index,
          },
        ],
        index
      )
    })
    const model = buildWellCompilationModel({ well, fieldEvents: events })
    const sheet = buildFieldSheetModel({
      well,
      contacts: [],
      assets: [],
      observations: model.rows as any,
      sensorDeployments: [],
      sampleMethodsBySampleId: {},
      includeConfidentialContacts: false,
      printedAt: new Date('2026-12-09T12:00:00Z'),
    })
    expect(model.rows).toHaveLength(12)
    expect(sheet.readings).toHaveLength(READINGS_ROW_LIMIT)
    expect(sheet.yearSpan).toBe('2015\u20132027')
    expect((model.chartSeries[0] as any).data).toHaveLength(12)
  })
})

describe('fetchWellCompilationData has no history query', () => {
  it('fetches details once and builds the model without observation history list calls', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T12:00:00Z'))
    const custom = vi.fn(async () => ({
      data: {
        well: { id: 42, name: 'WL-0042' },
        contacts: [],
        deployments: [],
        sensors: [],
        field_events: [
          eventFor('2025-02-03', [
            { id: 2, date: '2025-02-03T17:00:00.000Z', depth: 7 },
          ]),
        ],
      },
    }))
    const getList = vi.fn()
    const result = await fetchWellCompilationData(
      { custom, getList } as any,
      42
    )
    expect(custom).toHaveBeenCalledTimes(1)
    expect(custom).toHaveBeenCalledWith({
      url: 'thing/water-well/42/details',
      method: 'get',
    })
    expect(getList).not.toHaveBeenCalled()
    expect(result.model.rows.map((row) => row.id)).toEqual([2])
    expect(result.model.yearSpan).toBe('2025\u20132026')
    vi.useRealTimers()
  })

  it('throws when the provider has no custom method', async () => {
    await expect(fetchWellCompilationData({}, 42)).rejects.toThrow(
      'Ocotillo data provider custom method is not available'
    )
  })
})
