import { describe, expect, it, vi } from 'vitest'
import {
  createSampleCache,
  fetchSampleMaps,
  fetchSampleMapsByIds,
  latestSampleIds,
} from '@/pages/ocotillo/thing/useSampleMaps'

const observationsFor = (sampleId: number, datetime: string) => [
  {
    sample_id: sampleId,
    observation_datetime: datetime,
  },
]

const providerFor = (
  handler?: (id: number) => Promise<{ data: unknown }> | { data: unknown }
) => ({
  getOne: vi.fn(async ({ id }: { id: number }) => {
    if (handler) return handler(id)
    return { data: { id, sample_method: `method-${id}`, contact: { id, name: `Crew ${id}` } } }
  }),
})

describe('createSampleCache', () => {
  it('shares one getOne per sample ID across wells/observations in a run', async () => {
    const provider = providerFor()
    const cache = createSampleCache(provider)

    const first = await fetchSampleMaps(
      provider,
      observationsFor(101, '2026-01-10T00:00:00.000Z'),
      cache
    )
    const second = await fetchSampleMaps(
      provider,
      observationsFor(101, '2026-02-10T00:00:00.000Z'),
      cache
    )

    expect(provider.getOne).toHaveBeenCalledTimes(1)
    expect(first.sampleMethodsBySampleId).toEqual(second.sampleMethodsBySampleId)
    expect(second.sampleContactsBySampleId['101']).toEqual({ id: 101, name: 'Crew 101' })
  })

  it('deduplicates concurrent calls for the same ID to one getOne', async () => {
    const provider = providerFor()
    const cache = createSampleCache(provider)

    await Promise.all([
      fetchSampleMapsByIds(provider, [7], cache),
      fetchSampleMapsByIds(provider, [7], cache),
      fetchSampleMapsByIds(provider, [7], cache),
    ])

    expect(provider.getOne).toHaveBeenCalledTimes(1)
  })

  it('does not retain rejected entries; a later call retries successfully', async () => {
    let attempts = 0
    const provider = providerFor(async (id: number) => {
      attempts += 1
      if (attempts === 1 && id === 7) throw new Error('500')
      return { data: { id, sample_method: `method-${id}`, contact: null } }
    })
    const cache = createSampleCache(provider)

    const first = await fetchSampleMapsByIds(provider, [7], cache)
    expect(first.sampleMethodsBySampleId).toEqual({})

    const retry = await fetchSampleMapsByIds(provider, [7], cache)
    expect(retry.sampleMethodsBySampleId).toEqual({ 7: 'method-7' })
    expect(provider.getOne).toHaveBeenCalledTimes(2)
  })

  it('starts fresh per cache so a new run refetches', async () => {
    const provider = providerFor()

    await fetchSampleMapsByIds(provider, [5], createSampleCache(provider))
    await fetchSampleMapsByIds(provider, [5], createSampleCache(provider))

    expect(provider.getOne).toHaveBeenCalledTimes(2)
  })

  it('skips failed and null-data samples without crashing', async () => {
    const provider = providerFor(async (id: number) => {
      if (id === 7) throw new Error('500')
      return { data: id === 8 ? null : { id, sample_method: ` method-${id} `, contact: null } }
    })

    const maps = await fetchSampleMapsByIds(provider, [7, 8, 9])

    expect(maps.sampleMethodsBySampleId).toEqual({ 9: 'method-9' })
    expect(maps.sampleContactsBySampleId).toEqual({ '9': null })
  })

  it('produces identical maps cached vs uncached', async () => {
    const ids = [101, 102, 103]
    const providerA = providerFor()
    const providerB = providerFor()

    const uncached = await fetchSampleMapsByIds(providerA, ids)
    const cached = await fetchSampleMapsByIds(
      providerB,
      ids,
      createSampleCache(providerB)
    )

    expect(cached).toEqual(uncached)
  })
})

describe('latestSampleIds', () => {
  it('keeps the two newest unique sample IDs with observations', () => {
    const ids = latestSampleIds([
      ...observationsFor(1, '2026-01-01T00:00:00.000Z'),
      ...observationsFor(2, '2026-03-02T00:00:00.000Z'),
      ...observationsFor(3, '2026-03-01T00:00:00.000Z'),
      ...observationsFor(2, '2026-02-01T00:00:00.000Z'),
    ])

    expect(ids).toEqual([2, 3])
  })
})
