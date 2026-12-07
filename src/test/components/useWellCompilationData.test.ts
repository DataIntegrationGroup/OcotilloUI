import { describe, expect, it } from 'vitest'
import { buildWellCompilationModel } from '@/hooks/useWellCompilationData'
import type { IFieldEvent } from '@/interfaces/ocotillo'

/**
 * Field Compilation Notes — FIX 1: chart series and year span must derive
 * from field events only (C29 + C30).
 */

describe('buildWellCompilationModel — field-event-only chart', () => {
  const well = { id: 217, name: 'WL-0217' }

  // A logger observation that does NOT have a corresponding field event.
  // In the old code this would produce one dot per daily reading.
  const loggerObs = Array.from({ length: 50 }, (_, i) => ({
    id: 9000 + i,
    observation_datetime: new Date(
      `2026-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}T17:00:00Z`
    ),
    depth_to_water_bgs: 39.5 + i * 0.01,
    value: 41.6,
  }))

  // Three field events with three corresponding observations.
  const fieldEvents = [
    {
      id: 7001,
      event_date: '2025-10-28T17:00:00Z',
      notes: null,
      field_activities: [
        {
          id: 8001,
          notes: null,
          samples: [
            {
              id: 100,
              sample_date: '2025-10-28T17:00:00Z',
              observations: [
                {
                  id: 1001,
                  observation_datetime: '2025-10-28T17:00:00Z',
                  depth_to_water_bgs: 39.71,
                },
              ],
            },
          ],
        },
      ],
    },
    {
      id: 7002,
      event_date: '2026-04-14T17:00:00Z',
      notes: null,
      field_activities: [
        {
          id: 8002,
          notes: null,
          samples: [
            {
              id: 101,
              sample_date: '2026-04-14T17:00:00Z',
              observations: [
                {
                  id: 1002,
                  observation_datetime: '2026-04-14T17:00:00Z',
                  depth_to_water_bgs: 39.18,
                },
              ],
            },
          ],
        },
      ],
    },
    {
      id: 7003,
      event_date: '2026-10-21T17:00:00Z',
      notes: null,
      field_activities: [
        {
          id: 8003,
          notes: null,
          samples: [
            {
              id: 102,
              sample_date: '2026-10-21T17:00:00Z',
              observations: [
                {
                  id: 1003,
                  observation_datetime: '2026-10-21T17:00:00Z',
                  depth_to_water_bgs: 39.52,
                },
              ],
            },
          ],
        },
      ],
    },
  ] as unknown as IFieldEvent[]

  it('a logger well with many observations and few field events produces only field-event dots', () => {
    const model = buildWellCompilationModel({
      well,
      fieldEvents,
      history: loggerObs as any[],
    })

    // Chart must have exactly 3 points (one per field event)
    expect(model.chartSeries).toHaveLength(1)
    expect(model.chartSeries[0].data).toHaveLength(3)

    // Year span should be from field events only (2025–2026), not all 50 dates
    expect(model.yearSpan).toBe('2025–2026')

    // Rows must also be 3 (from the same 3 field events)
    expect(model.rows).toHaveLength(3)
  })

  it('field events and history can differ in count; chart follows field events', () => {
    // 5 logger observations but only 2 field events.
    const miniFieldEvents = [
      {
        id: 7010,
        event_date: '2026-04-14T17:00:00Z',
        notes: null,
        field_activities: [
          {
            id: 8010,
            notes: null,
            samples: [
              {
                id: 200,
                sample_date: '2026-04-14T17:00:00Z',
                observations: [
                  {
                    id: 2001,
                    observation_datetime: '2026-04-14T17:00:00Z',
                    depth_to_water_bgs: 39.18,
                  },
                ],
              },
            ],
          },
        ],
      },
    ]

    const miniHistory = [
      ...loggerObs.slice(0, 20).map((o) => ({
        ...o,
        observation_datetime: new Date(
          `2025-${String(o.id - 8999).padStart(2, '0')}-01T17:00:00Z`
        ),
      })),
      ...miniFieldEvents[0].field_activities[0].samples[0].observations.map(
        (o) => ({
          id: o.id + 5000,
          observation_datetime: new Date(o.observation_datetime!),
          depth_to_water_bgs: o.depth_to_water_bgs,
        })
      ),
    ]

    const model = buildWellCompilationModel({
      well,
      fieldEvents: miniFieldEvents as any[],
      history: miniHistory as any[],
    })

    expect(model.chartSeries[0].data).toHaveLength(1) // 1 field event
    expect(model.rows).toHaveLength(1) // 1 field event
  })
})
