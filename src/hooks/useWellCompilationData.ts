import { type BaseRecord, useDataProvider, useList } from '@refinedev/core'
import { useQuery } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'
import type { WaterLevelObservationRow } from '@/components/card/RecentWaterLevelObservations'
import {
  buildWeaverQrDataUrl,
  buildWellMapsQrDataUrl,
} from '@/components/pdf/chemistry/wellQrCode'
import type { FieldSheetHtmlArgs } from '@/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument'
import { inlineFieldSheetPhotos } from '@/components/pdf/fieldCompilation/html/fieldSheetPhotos'
import type {
  IAsset,
  IContact,
  IFieldEvent,
  IWell,
  IWellDetails,
} from '@/interfaces/ocotillo'
import type { IHydrographDatasource } from '@/interfaces/st2'
import { buildHydrographDatasource } from '@/pages/ocotillo/thing/hydrographDatasource'
import {
  fetchSampleMaps,
  latestSampleIds,
} from '@/pages/ocotillo/thing/useSampleMaps'
import type { SensorDeploymentRow } from '@/utils'
import { useSensorDeploymentRows } from './useSensorDeploymentRows'
import { useWellDetails } from './useWellDetails'

export const FCN_HISTORY_FIELD_EVENT_LIMIT = 25

export type CompilationRow = Partial<WaterLevelObservationRow> & {
  water_level_staff_contact?: unknown
}

type StatusSource = {
  groundwater_level_reason?: string | null
  level_status?: string | null
}

export const levelStatusOf = (o: StatusSource | null | undefined): string =>
  (o?.groundwater_level_reason ?? o?.level_status ?? '').trim()

const newestFirst = <T extends { observation_datetime?: string | null }>(
  rows: readonly T[]
): T[] =>
  rows
    .filter((row) => row.observation_datetime != null)
    .sort(
      (a, b) =>
        new Date(b.observation_datetime!).getTime() -
        new Date(a.observation_datetime!).getTime()
    )

const eventTime = (event: IFieldEvent | null | undefined): number => {
  if (!event) return -Infinity
  const dates = (event.field_activities ?? [])
    .flatMap((activity) => activity.samples ?? [])
    .flatMap((sample) => sample.observations ?? [])
    .map((observation) => observation.observation_datetime)
    .filter((value): value is string => typeof value === 'string' && value > '')
    .map((value) => new Date(value).getTime())
    .filter((value) => !Number.isNaN(value))
  if (dates.length) return Math.max(...dates)
  const eventDate = event.event_date ?? event.created_at
  if (eventDate) {
    const time = new Date(eventDate).getTime()
    return Number.isNaN(time) ? -Infinity : time
  }
  return -Infinity
}

const dedupeRows = (rows: readonly CompilationRow[]): CompilationRow[] => {
  const seen = new Set<string>()
  return rows.filter((row) => {
    const key =
      row.id != null
        ? `id:${row.id}`
        : row.observation_datetime != null
          ? `dt:${new Date(row.observation_datetime).getTime()}|${row.sample_id ?? ''}|${row.depth_to_water_bgs ?? ''}`
          : null
    if (key === null) return true
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export const buildCompilationRows = (
  fieldEvents: readonly (IFieldEvent | null | undefined)[] | null | undefined
): CompilationRow[] => {
  const events = [...(fieldEvents ?? [])]
    .filter((event): event is IFieldEvent => event != null)
    .sort((a, b) => eventTime(b) - eventTime(a))
    .slice(0, FCN_HISTORY_FIELD_EVENT_LIMIT)
  const flattened = events.flatMap((event) =>
    (event.field_activities ?? []).flatMap((activity) =>
      (activity.samples ?? []).flatMap((sample) =>
        (sample.observations ?? []).map((observation): CompilationRow => {
          const status = levelStatusOf(observation as StatusSource)
          return {
            ...observation,
            depth_to_water_bgs: observation.depth_to_water_bgs ?? undefined,
            measuring_point_height:
              observation.measuring_point_height ?? undefined,
            value: observation.value ?? undefined,
            level_status: status || null,
            water_level_method: sample.sample_method ?? undefined,
            water_level_status:
              observation.groundwater_level_reason ?? undefined,
            water_level_measuring_staff: sample.contact?.name ?? undefined,
            water_level_staff_contact: sample.contact ?? undefined,
            water_level_notes:
              sample.notes ?? activity.notes ?? event.notes ?? undefined,
            water_level_data_quality: observation.nma_data_quality ?? undefined,
          } as CompilationRow
        })
      )
    )
  )
  return dedupeRows(newestFirst(flattened))
}

export const yearSpanOf = (
  observations: readonly { observation_datetime?: string | Date | null }[],
  visitYear?: number
): string => {
  const years = observations
    .filter((o) => o.observation_datetime != null)
    .map((o) => new Date(o.observation_datetime!).getFullYear())
    .filter((y) => !Number.isNaN(y))
  if (!years.length) return ''
  const firstYear = Math.min(...years)
  const lastYear = Math.max(...years)
  const visit =
    visitYear != null && Number.isFinite(visitYear) ? visitYear : lastYear
  // Title end matches the chart frame (Hydrograph frameEndYear): the band
  // after the current/visit year, plus one more year when the visit year
  // already holds a reading.
  const frameEndYear = Math.max(lastYear + 2, visit + 1)
  return `${firstYear}–${frameEndYear - 1}`
}

export type WellCompilationModel = {
  rows: CompilationRow[]
  chartSeries: IHydrographDatasource[]
  yearSpan: string
}

export const buildWellCompilationModel = ({
  well,
  fieldEvents,
  visitYear = new Date().getFullYear(),
}: {
  well: Pick<IWell, 'id' | 'name'> | null | undefined
  fieldEvents: readonly (IFieldEvent | null | undefined)[] | null | undefined
  visitYear?: number
}): WellCompilationModel => {
  const rows = buildCompilationRows(fieldEvents)
  return {
    rows,
    chartSeries: buildHydrographDatasource(well, rows),
    yearSpan: yearSpanOf(rows, visitYear),
  }
}

type DetailsProvider = {
  custom?: (params: {
    url: string
    method: 'get'
  }) => Promise<{ data: unknown }>
}

export const fetchWellCompilationData = async (
  provider: DetailsProvider,
  wellId: number
): Promise<{ details: IWellDetails; model: WellCompilationModel }> => {
  if (!provider.custom) {
    throw new Error('Ocotillo data provider custom method is not available')
  }
  const detailsResult = await provider.custom({
    url: `thing/water-well/${wellId}/details`,
    method: 'get',
  })
  const details = detailsResult.data as IWellDetails
  return {
    details,
    model: buildWellCompilationModel({
      well: details.well,
      fieldEvents: details.field_events,
    }),
  }
}

export type WellCompilationSnapshot = {
  well: IWell | undefined
  details: IWellDetails | undefined
  rows: CompilationRow[]
  chartSeries: IHydrographDatasource[]
  yearSpan: string
  contacts: IContact[]
  assets: BaseRecord[]
  sensorDeployments: SensorDeploymentRow[]
  sampleMethodsBySampleId: Record<number, string>
  sampleContactsBySampleId: Record<string, IContact | null | undefined>
  fieldStaffContact: IContact | undefined
  qrDataUrl: string | undefined
  mapsQrDataUrl: string | null
  isLoading: boolean
  progress: number
  refetch?: () => Promise<void>
}

export type FieldSheetOptions = {
  includeOwnerPage: boolean
  includeConfidentialContacts?: boolean
  printedAt?: Date
  title?: string
}

export const buildWellFieldSheetHtmlArgs = (
  snapshot: WellCompilationSnapshot,
  options: FieldSheetOptions
): FieldSheetHtmlArgs => {
  if (!snapshot.well) {
    throw new Error('Field sheet requires a loaded well')
  }
  return {
    well: snapshot.well,
    contacts: snapshot.contacts,
    assets: snapshot.assets,
    observations: snapshot.rows,
    sensorDeployments: snapshot.sensorDeployments,
    sampleMethodsBySampleId: snapshot.sampleMethodsBySampleId,
    sampleContactsBySampleId: snapshot.sampleContactsBySampleId,
    includeConfidentialContacts: options.includeConfidentialContacts === true,
    standalone: true,
    includeOwnerPage: options.includeOwnerPage,
    qrDataUrl: snapshot.qrDataUrl ?? null,
    mapsQrDataUrl: snapshot.mapsQrDataUrl ?? null,
    fieldStaffContact: snapshot.fieldStaffContact,
    yearSpan: snapshot.yearSpan,
    chartSeries: snapshot.chartSeries,
    ...(options.printedAt ? { printedAt: options.printedAt } : {}),
    ...(options.title ? { title: options.title } : {}),
  }
}

const EMPTY_CONTACTS: IContact[] = []
const EMPTY_ASSETS: BaseRecord[] = []
const EMPTY_DEPLOYMENTS: readonly never[] = []
const EMPTY_SENSORS: readonly never[] = []
const EMPTY_SAMPLE_MAPS = {
  sampleMethodsBySampleId: {} as Record<number, string>,
  sampleContactsBySampleId: {} as Record<string, IContact | null>,
}

const ASSET_QUERY_OPTIONS = {
  staleTime: 9 * 60 * 1000,
  gcTime: 10 * 60 * 1000,
  refetchInterval: 10 * 60 * 1000,
  refetchIntervalInBackground: false,
  refetchOnMount: 'always' as const,
}

export const useWellCompilationData = (
  thingId: string | number | undefined,
  well?: Pick<IWell, 'id' | 'name'> | null,
  { enabled = true }: { enabled?: boolean } = {}
): WellCompilationSnapshot => {
  const dataProvider = useDataProvider()
  const details = useWellDetails(thingId, { enabled })
  const { result: assetResult, query: assetQuery } = useList<IAsset>({
    resource: 'asset',
    dataProviderName: 'ocotillo',
    meta: { params: { thing_id: thingId } },
    queryOptions: {
      enabled: enabled && Boolean(thingId),
      ...ASSET_QUERY_OPTIONS,
    },
  })

  const resolvedWell = (well ?? details.well) as IWell | undefined
  const model = useMemo(
    () =>
      buildWellCompilationModel({
        well: resolvedWell,
        fieldEvents: details.data?.field_events,
      }),
    [resolvedWell, details.data?.field_events]
  )

  const sensorDeployments = useSensorDeploymentRows({
    deployments: details.data?.deployments ?? EMPTY_DEPLOYMENTS,
    sensors: details.data?.sensors ?? EMPTY_SENSORS,
  })

  const sampleIds = useMemo(() => latestSampleIds(model.rows), [model.rows])
  const sampleIdsKey = sampleIds.join(',')
  const sampleMapsQuery = useQuery({
    queryKey: [
      'fcn-sample-maps',
      thingId == null ? '' : String(thingId),
      sampleIdsKey,
    ] as const,
    queryFn: () => fetchSampleMaps(dataProvider('ocotillo'), model.rows),
    enabled: enabled && Boolean(thingId) && sampleIds.length > 0,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  })
  const sampleMapsLoading =
    Boolean(thingId) && sampleIds.length > 0 && sampleMapsQuery.isLoading
  const sampleMaps = sampleMapsQuery.data ?? EMPTY_SAMPLE_MAPS

  const coordinateKey = (() => {
    const coordinates = resolvedWell?.current_location?.geometry?.coordinates
    return Array.isArray(coordinates) ? coordinates.join(',') : ''
  })()
  const qrQuery = useQuery({
    queryKey: [
      'fcn-well-qr',
      thingId == null ? '' : String(thingId),
      resolvedWell?.name ?? '',
      coordinateKey,
    ] as const,
    queryFn: async () => {
      const [qrDataUrl, mapsQrDataUrl] = await Promise.all([
        buildWeaverQrDataUrl(resolvedWell?.name),
        buildWellMapsQrDataUrl(resolvedWell),
      ])
      return { qrDataUrl: qrDataUrl ?? undefined, mapsQrDataUrl }
    },
    enabled: enabled && Boolean(thingId && resolvedWell),
    staleTime: 60 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
  })
  const qrLoading = Boolean(thingId && resolvedWell) && qrQuery.isLoading

  const isLoading =
    details.isLoading || assetQuery.isLoading || sampleMapsLoading || qrLoading

  const progress = !thingId
    ? 0
    : isLoading
      ? (details.data ? 40 : 0) +
        (!assetQuery.isLoading ? 15 : 0) +
        (!sampleMapsLoading ? 25 : 0) +
        (!qrLoading ? 20 : 0)
      : 100

  const fieldStaffContact = useMemo<IContact | undefined>(() => {
    const row = model.rows.find((candidate) => candidate.sample_id != null)
    if (!row) return undefined
    const mapped =
      row.sample_id != null
        ? sampleMaps.sampleContactsBySampleId[String(row.sample_id)]
        : null
    const inline = row.water_level_staff_contact as IContact | null | undefined
    return mapped ?? inline ?? undefined
  }, [model.rows, sampleMaps.sampleContactsBySampleId])

  const contacts = details.data?.contacts ?? EMPTY_CONTACTS
  const assetRows = assetResult?.data ?? EMPTY_ASSETS
  const photoAssetsKey = assetRows
    .map((asset) => `${String((asset as { id?: unknown }).id ?? '')}:${String((asset as { signed_url?: string | null }).signed_url ?? '')}`)
    .join('|')
  const photoQuery = useQuery({
    queryKey: [
      'fcn-field-sheet-photos',
      thingId == null ? '' : String(thingId),
      photoAssetsKey,
    ] as const,
    queryFn: () => inlineFieldSheetPhotos(assetRows),
    enabled: Boolean(thingId) && assetRows.length > 0,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  })
  const assets = photoQuery.data ?? assetRows
  const { refetch: refetchDetails } = details.query
  const refetch = useCallback(async () => {
    await refetchDetails()
  }, [refetchDetails])

  return useMemo(
    () => ({
      well: resolvedWell,
      details: details.data,
      rows: model.rows,
      chartSeries: model.chartSeries,
      yearSpan: model.yearSpan,
      contacts,
      assets,
      sensorDeployments,
      sampleMethodsBySampleId: sampleMaps.sampleMethodsBySampleId,
      sampleContactsBySampleId: sampleMaps.sampleContactsBySampleId,
      fieldStaffContact,
      qrDataUrl: qrQuery.data?.qrDataUrl,
      mapsQrDataUrl: qrQuery.data?.mapsQrDataUrl ?? null,
      isLoading,
      progress,
      refetch,
    }),
    [
      resolvedWell,
      details.data,
      model,
      contacts,
      assets,
      sensorDeployments,
      sampleMaps,
      fieldStaffContact,
      qrQuery.data,
      isLoading,
      progress,
      refetch,
    ]
  )
}
