import type { IContact } from '@/interfaces/ocotillo'

type SampleLike = {
  sample_method?: string | null
  contact?: IContact | null
}

type ObservationLike = {
  observation_datetime?: string | Date | null
  sample_id?: number | null
}

export const latestSampleIds = (
  observations: readonly ObservationLike[],
  count = 2
): number[] =>
  Array.from(
    new Set(
      [...observations]
        .filter((observation) => observation.observation_datetime)
        .sort(
          (a, b) =>
            new Date(b.observation_datetime!).getTime() -
            new Date(a.observation_datetime!).getTime()
        )
        .slice(0, count)
        .map((observation) => observation.sample_id)
        .filter((sampleId): sampleId is number => typeof sampleId === 'number')
    )
  )

type SampleProvider = {
  getOne: (params: { resource: string; id: number }) => Promise<{ data: unknown }>
}

export type SampleCache = {
  getOne: (id: number) => Promise<{ data: unknown }>
}

export const createSampleCache = (provider: SampleProvider): SampleCache => {
  const fulfilled = new Map<number, { data: unknown }>()
  const pending = new Map<number, Promise<{ data: unknown }>>()

  return {
    getOne: (id: number) => {
      if (fulfilled.has(id)) return Promise.resolve(fulfilled.get(id)!)

      const inFlight = pending.get(id)
      if (inFlight) return inFlight

      const request = provider
        .getOne({ resource: 'ocotillo.sample', id })
        .then((result) => {
          pending.delete(id)
          fulfilled.set(id, result)
          return result
        })
        .catch((error) => {
          pending.delete(id)
          throw error
        })

      pending.set(id, request)
      return request
    },
  }
}

export const fetchSampleMapsByIds = async (
  provider: SampleProvider,
  sampleIds: readonly number[],
  cache?: SampleCache | null
) => {
  const settled = await Promise.allSettled(
    sampleIds.map((id) =>
      cache
        ? cache.getOne(id)
        : provider.getOne({ resource: 'ocotillo.sample', id })
    )
  )
  const samples = settled
    .map((result, index) =>
      result.status === 'fulfilled' && result.value?.data
        ? ([sampleIds[index], result.value.data as SampleLike] as const)
        : null
    )
    .filter(
      (entry): entry is readonly [number, SampleLike] => entry !== null
    )

  return {
    sampleMethodsBySampleId: Object.fromEntries(
      samples.map(([sampleId, sample]) => [
        sampleId,
        sample.sample_method?.trim() || '-',
      ])
    ) as Record<number, string>,
    sampleContactsBySampleId: Object.fromEntries(
      samples.map(([sampleId, sample]) => [
        String(sampleId),
        sample.contact ?? null,
      ])
    ) as Record<string, IContact | null>,
  }
}

export const fetchSampleMaps = async (
  provider: SampleProvider,
  observations: readonly ObservationLike[],
  cache?: SampleCache | null
) => fetchSampleMapsByIds(provider, latestSampleIds(observations), cache)
