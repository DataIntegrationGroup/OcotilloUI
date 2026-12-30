// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  custom: vi.fn(),
  getOne: vi.fn(),
  getList: vi.fn(),
  assets: [{ id: 11, filename: 'well.png' }],
  useList: vi.fn((_options?: unknown) => ({
    result: { data: [{ id: 11, filename: 'well.png' }] },
    query: { isLoading: false },
  })),
}))

vi.mock('@refinedev/core', async () => {
  const actual =
    await vi.importActual<typeof import('@refinedev/core')>('@refinedev/core')
  return {
    ...actual,
    useDataProvider: () => () => ({
      custom: mocks.custom,
      getOne: mocks.getOne,
      getList: mocks.getList,
    }),
    useList: (args: unknown) => mocks.useList(args),
  }
})

vi.mock('@/components/pdf/chemistry/wellQrCode', () => ({
  buildWeaverQrDataUrl: async (name?: string) =>
    name ? `weaver:${name}` : null,
  buildWellMapsQrDataUrl: async (well?: { id?: number }) =>
    well?.id ? `maps:${well.id}` : null,
  buildGoogleMapsQrDataUrl: async () => null,
}))

import { useWellCompilationData } from '@/hooks/useWellCompilationData'

const eventFor = (
  eventDate: string,
  sampleId: number,
  depth: number,
  contactName: string,
  eventIndex: number
) => ({
  id: eventIndex + 1,
  event_date: eventDate,
  field_activities: [
    {
      id: eventIndex + 1,
      samples: [
        {
          id: eventIndex + 1,
          sample_id: sampleId,
          sample_method: 'inline-method',
          contact: { id: sampleId, name: contactName },
          observations: [
            {
              id: eventIndex + 10,
              sample_id: sampleId,
              observation_datetime: `${eventDate}T17:00:00.000Z`,
              depth_to_water_bgs: depth,
              unit: 'ft',
              groundwater_level_reason: 'Water level not affected',
            },
          ],
        },
      ],
    },
  ],
})

const details = () => ({
  well: {
    id: 42,
    name: 'WL-0042',
    current_location: { geometry: { coordinates: [-106.7, 32.3] } },
  },
  contacts: [{ id: 1, name: 'Site contact' }],
  deployments: [],
  sensors: [],
  field_events: [
    eventFor('2024-01-10', 101, 9, 'Old crew', 0),
    eventFor('2026-03-04', 102, 8, 'Newest crew', 1),
  ],
})

const wrapper = ({ children }: { children: React.ReactNode }) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('useWellCompilationData shared snapshot', () => {
  beforeEach(() => {
    mocks.custom.mockReset()
    mocks.getOne.mockReset()
    mocks.getList.mockReset()
    mocks.useList.mockClear()
    mocks.custom.mockResolvedValue({ data: details() })
    mocks.getOne.mockImplementation(async ({ id }: { id: number }) => ({
      data: {
        sample_method: `mapped-${id}`,
        contact: { id, name: `Mapped Crew ${id}` },
      },
    }))
  })

  it('loads once from details and sample maps without any history list query', async () => {
    const { result } = renderHook(() => useWellCompilationData('42'), {
      wrapper,
    })
    expect(result.current.isLoading).toBe(true)

    await waitFor(() => expect(result.current.isLoading).toBe(false))

    expect(mocks.custom).toHaveBeenCalledTimes(1)
    expect(mocks.custom).toHaveBeenCalledWith({
      url: 'thing/water-well/42/details',
      method: 'get',
    })
    expect(mocks.getOne.mock.calls.map(([params]) => params.id)).toEqual([
      102, 101,
    ])
    expect(mocks.getList).not.toHaveBeenCalled()
    expect(
      mocks.useList.mock.calls.every(
        ([args]: any[]) => args.resource === 'asset'
      )
    ).toBe(true)
    expect(
      mocks.useList.mock.calls.some(
        ([args]: any[]) =>
          args.resource === 'observation' ||
          (args.meta?.params?.thing_id !== undefined &&
            args.resource !== 'asset')
      )
    ).toBe(false)

    expect(result.current.well?.name).toBe('WL-0042')
    expect(result.current.rows.map((row) => row.id)).toEqual([11, 10])
    expect(result.current.rows[0]?.depth_to_water_bgs).toBe(8)
    expect(result.current.yearSpan).toBe('2024\u20132027')
    expect(result.current.chartSeries).toHaveLength(1)
    expect(
      (result.current.chartSeries[0] as any).data.map((p: any) => p.result)
    ).toEqual([9, 8])
    expect(result.current.contacts).toEqual([{ id: 1, name: 'Site contact' }])
    expect(result.current.assets).toEqual([{ id: 11, filename: 'well.png' }])
    expect(result.current.sampleMethodsBySampleId).toEqual({
      101: 'mapped-101',
      102: 'mapped-102',
    })
    expect(result.current.fieldStaffContact).toEqual({
      id: 102,
      name: 'Mapped Crew 102',
    })
    expect(result.current.qrDataUrl).toBe('weaver:WL-0042')
    expect(result.current.mapsQrDataUrl).toBe('maps:42')
    expect(result.current.progress).toBe(100)
  })

  it('stays loading until sample maps resolve', async () => {
    let resolveSamples!: (value: { data: unknown }) => void
    const pendingSamples = new Promise<{ data: unknown }>((resolve) => {
      resolveSamples = resolve
    })
    mocks.getOne.mockImplementation(() => pendingSamples)
    const { result } = renderHook(() => useWellCompilationData('42'), {
      wrapper,
    })

    await waitFor(() => expect(mocks.custom).toHaveBeenCalled())
    await waitFor(() => expect(mocks.getOne).toHaveBeenCalled())
    expect(result.current.isLoading).toBe(true)

    resolveSamples({
      data: { sample_method: 'late', contact: { name: 'Late' } },
    })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.progress).toBe(100)
  })

  it('skips sample lookups when there are no field-event rows', async () => {
    mocks.custom.mockResolvedValue({
      data: { ...details(), field_events: [] },
    })
    const { result } = renderHook(() => useWellCompilationData('42'), {
      wrapper,
    })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(mocks.getOne).not.toHaveBeenCalled()
    expect(result.current.rows).toEqual([])
    expect(result.current.yearSpan).toBe('')
    expect(result.current.fieldStaffContact).toBeUndefined()
  })
})
