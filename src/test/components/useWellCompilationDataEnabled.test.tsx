// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  custom: vi.fn(),
  getOne: vi.fn(),
  getList: vi.fn(),
  useList: vi.fn((_options?: unknown) => ({
    result: { data: [{ id: 11, filename: 'well.png' }] },
    query: { isLoading: false },
  })),
  buildWeaverQrDataUrl: vi.fn(async () => null),
  buildWellMapsQrDataUrl: vi.fn(async () => null),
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
  buildWeaverQrDataUrl: mocks.buildWeaverQrDataUrl,
  buildWellMapsQrDataUrl: mocks.buildWellMapsQrDataUrl,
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

describe('useWellCompilationData enabled gate (BDMS-1636 F7)', () => {
  beforeEach(() => {
    mocks.custom.mockReset()
    mocks.getOne.mockReset()
    mocks.getList.mockReset()
    mocks.useList.mockClear()
    mocks.buildWeaverQrDataUrl.mockClear()
    mocks.buildWellMapsQrDataUrl.mockClear()
    mocks.custom.mockResolvedValue({ data: details() })
    mocks.getOne.mockImplementation(async ({ id }: { id: number }) => ({
      data: {
        sample_method: `mapped-${id}`,
        contact: { id, name: `Mapped Crew ${id}` },
      },
    }))
  })

  it('issues no asset, sample-map or QR work while disabled and loads once enabled', async () => {
    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) =>
        useWellCompilationData('42', undefined, { enabled }),
      { wrapper, initialProps: { enabled: false } }
    )

    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(mocks.custom).not.toHaveBeenCalled()
    expect(mocks.useList).toHaveBeenCalledTimes(1)
    expect(
      (mocks.useList.mock.calls[0]![0] as { queryOptions: { enabled: boolean } })
        .queryOptions.enabled
    ).toBe(false)
    expect(mocks.getOne).not.toHaveBeenCalled()
    expect(mocks.buildWeaverQrDataUrl).not.toHaveBeenCalled()
    expect(mocks.buildWellMapsQrDataUrl).not.toHaveBeenCalled()
    expect(result.current.well).toBeUndefined()
    expect(result.current.isLoading).toBe(false)

    rerender({ enabled: true })

    await waitFor(() => expect(result.current.isLoading).toBe(false))

    expect(mocks.custom).toHaveBeenCalledTimes(1)
    expect(mocks.custom).toHaveBeenCalledWith({
      url: 'thing/water-well/42/details',
      method: 'get',
    })
    expect(mocks.getOne.mock.calls.map(([params]) => params.id)).toEqual([
      102, 101,
    ])
    expect(
      mocks.useList.mock.calls.filter(
        ([args]) => (args as { resource?: string }).resource === 'asset'
      ).length
    ).toBeGreaterThan(0)
    expect(mocks.buildWeaverQrDataUrl).toHaveBeenCalledWith('WL-0042')
    expect(mocks.buildWellMapsQrDataUrl).toHaveBeenCalledWith(
      expect.objectContaining({ id: 42 })
    )
    expect(result.current.well?.name).toBe('WL-0042')
    expect(result.current.qrDataUrl).toBeUndefined()
  })
})
