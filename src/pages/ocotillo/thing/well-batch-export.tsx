import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import {
  Checklist,
  ContentPaste,
  DeleteOutline,
  FileDownload,
  FactCheck,
  Search,
} from '@mui/icons-material'
import { BaseRecord, useDataProvider, useNotification } from '@refinedev/core'
import { List, useAutocomplete } from '@refinedev/mui'
import { AppBreadcrumb } from '@/components/AppBreadcrumb'
import {
  IContact,
  IObservation,
  IWell,
  IWellDetails,
  WellBundle,
  WellChipState,
} from '@/interfaces/ocotillo'
import {
  buildWeaverQrDataUrl,
  buildWellMapsQrDataUrl,
} from '@/components/pdf/chemistry/wellQrCode'
import { renderHtmlToPdf, downloadPdfBytes } from '@/components/pdf/forme/renderer'
import {
  buildFieldSheetHtmlDocument,
  buildFieldSheetHtmlDocuments,
} from '@/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument'
import { inlineFieldSheetPhotos } from '@/components/pdf/fieldCompilation/html/fieldSheetPhotos'
import { waterLevelReadings } from '@/components/pdf/fieldCompilation/model/buildFieldSheetModel'
import {
  type DeploymentLike,
  type SensorLike,
  buildBatchFilename,
  buildPdfFilename,
  buildSensorDeploymentRows,
  buildSnapshotFromBundle,
  buildWellLookup,
  compactLookupKey,
  expandPasteLines,
  formatWellChipLabel,
  formatWellChipSummary,
  markBundleFailures,
  normalizeLookupKey,
  parseIds,
  safeFilenamePrefix,
  selectBundleResults,
  summarizeWellChips,
} from '@/utils'
import { useAccessCapabilities } from '@/hooks'
import {
  buildWellCompilationModel,
  buildWellFieldSheetHtmlArgs,
} from '@/hooks/useWellCompilationData'
import {
  createSampleCache,
  fetchSampleMaps,
  fetchSampleMapsByIds,
  type SampleCache,
} from './useSampleMaps'
import { BatchRouteMap } from './components/BatchRouteMap'
import { ExportDialog } from './components/ExportDialog'
const TOKEN_RESOLVE_CONCURRENCY = 5
const TOKEN_RESOLVE_PAGE_SIZE = 200
const TOKEN_RESOLVE_MAX_PAGES = 20
const BUNDLE_FETCH_CONCURRENCY = 4
const BUNDLE_RESOURCE_PAGE_SIZE = 100
const BUNDLE_RESOURCE_MAX_PAGES = 20

type BatchNotification = {
  type: 'success' | 'error' | 'warning'
  message: string
  description?: string
}

export const WellBatchExport = () => {
  const { open: notify } = useNotification()
  const notifyBatch = notify as unknown as
    | ((params: BatchNotification) => void)
    | undefined
  const { canViewConfidential } = useAccessCapabilities()
  const dataProvider = useDataProvider()
  const ocotilloDataProvider = dataProvider('ocotillo')
  const { autocompleteProps: searchAutocompleteProps } = useAutocomplete<IWell>({
    resource: 'thing/water-well',
    dataProviderName: 'ocotillo',
    onSearch: (value) => [
      {
        field: 'name',
        operator: 'contains',
        value,
      },
    ],
  })

  const [allWells, setAllWells] = useState<IWell[]>([])
  const [pasteValue, setPasteValue] = useState('')
  const [chips, setChips] = useState<WellChipState[]>([])
  const [bundlesByWellId, setBundlesByWellId] = useState<
    Record<number, WellBundle>
  >({})
  const [mapWellsById, setMapWellsById] = useState<Record<number, IWell>>({})
  const [failedMapWellIds, setFailedMapWellIds] = useState<Set<number>>(
    () => new Set()
  )
  const [isResolvingIds, setIsResolvingIds] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [progress, setProgress] = useState(0)
  const [filename, setFilename] = useState(buildBatchFilename())
  const [includeOwnerPage, setIncludeOwnerPage] = useState(true)
  const [downloadingWellId, setDownloadingWellId] = useState<number | null>(null)
  const chipDownloadInFlight = useRef(false)

  const upsertWells = useCallback((wells: readonly IWell[]) => {
    if (wells.length === 0) return
    setAllWells((prev) => {
      const nextById = new Map<number, IWell>()
      let changed = false

      prev.forEach((well) => nextById.set(well.id, well))
      wells.forEach((well) => {
        const existing = nextById.get(well.id)
        if (!existing) {
          changed = true
          nextById.set(well.id, well)
          return
        }

        if (
          existing.name !== well.name ||
          existing.release_status !== well.release_status ||
          existing.thing_type !== well.thing_type
        ) {
          changed = true
          nextById.set(well.id, well)
        }
      })

      return changed ? Array.from(nextById.values()) : prev
    })
  }, [])

  const mapWithConcurrency = useCallback(
    async <T, R>(
      items: T[],
      concurrency: number,
      runner: (item: T) => Promise<R>
    ): Promise<R[]> => {
      if (items.length === 0) return []
      const results = new Array<R>(items.length)
      let cursor = 0

      const worker = async () => {
        while (true) {
          const index = cursor
          cursor += 1
          if (index >= items.length) break
          results[index] = await runner(items[index])
        }
      }

      const workerCount = Math.max(1, Math.min(concurrency, items.length))
      await Promise.all(Array.from({ length: workerCount }, () => worker()))
      return results
    },
    []
  )

  const resolveTokenByApi = useCallback(
    async (token: string): Promise<IWell | undefined> => {
      const normalizedToken = normalizeLookupKey(token)
      const compactToken = compactLookupKey(token)

      let page = 1
      while (page <= TOKEN_RESOLVE_MAX_PAGES) {
        const result = await ocotilloDataProvider.getList({
          resource: 'thing/water-well',
          pagination: { currentPage: page, pageSize: TOKEN_RESOLVE_PAGE_SIZE },
          filters: [
            {
              field: 'name',
              operator: 'contains',
              value: token,
            },
          ],
        })

        const candidates = (result.data ?? []) as IWell[]
        const exactMatch =
          candidates.find(
            (well) =>
              normalizeLookupKey(String(well.name ?? '')) === normalizedToken
          ) ??
          candidates.find(
            (well) => compactLookupKey(String(well.name ?? '')) === compactToken
          )

        if (exactMatch) return exactMatch

        const reachedEnd =
          candidates.length < TOKEN_RESOLVE_PAGE_SIZE ||
          page * TOKEN_RESOLVE_PAGE_SIZE >= (result.total ?? 0)
        if (reachedEnd) break

        page += 1
      }

      return undefined
    },
    [ocotilloDataProvider]
  )

  useEffect(() => {
    const options = (searchAutocompleteProps.options ?? []) as readonly IWell[]
    upsertWells(options)
  }, [searchAutocompleteProps.options, upsertWells])

  const wellsById = useMemo(() => {
    const byId = new Map<number, IWell>()
    allWells.forEach((well) => byId.set(well.id, well))
    return byId
  }, [allWells])

  const wellLookup = useMemo(() => buildWellLookup(allWells), [allWells])

  const resolveWellFromToken = useCallback(
    (token: string) => {
      const normalizedToken = normalizeLookupKey(token)
      const compactToken = compactLookupKey(token)
      return (
        wellLookup.get(normalizedToken) ||
        (compactToken ? wellLookup.get(compactToken) : undefined)
      )
    },
    [wellLookup]
  )

  const resolvedIds = useMemo(
    () =>
      chips
        .filter((chip) => chip.status === 'resolved' && chip.wellId !== undefined)
        .map((chip) => chip.wellId as number),
    [chips]
  )

  const resolvedSelections = useMemo(
    () =>
      chips
        .filter((chip) => chip.status === 'resolved' && chip.wellId !== undefined)
        .map((chip) => {
          const id = chip.wellId as number
          return {
            id,
            name: wellsById.get(id)?.name ?? chip.query,
          }
        }),
    [chips, wellsById]
  )
  const resolvedNameById = useMemo(
    () => new Map(resolvedSelections.map((entry) => [entry.id, entry.name])),
    [resolvedSelections]
  )

  const selectedWellIds = useMemo(() => new Set(resolvedIds), [resolvedIds])

  const mapPreviewWells = useMemo(
    () =>
      resolvedIds
        .map(
          (id) => mapWellsById[id] ?? bundlesByWellId[id]?.well ?? wellsById.get(id)
        )
        .filter(Boolean) as IWell[],
    [resolvedIds, mapWellsById, bundlesByWellId, wellsById]
  )

  const notFoundChips = chips.filter((chip) => chip.status === 'error')
  const loadFailedChips = chips.filter((chip) => chip.status === 'load_failed')
  const chipSummary = summarizeWellChips(chips)

  const fetchBundle = useCallback(
    async (wellId: number, cache: SampleCache): Promise<WellBundle> => {
      if (!ocotilloDataProvider.custom) {
        throw new Error('Ocotillo data provider custom method is not available')
      }

      const detailsResult = await ocotilloDataProvider.custom<IWellDetails>({
        url: `thing/water-well/${wellId}/details`,
        method: 'get',
      })
      const wellDetails = detailsResult.data
      const model = buildWellCompilationModel({
        well: wellDetails.well,
        fieldEvents: wellDetails.field_events,
      })

      const fetchThingResource = async <T extends BaseRecord>(resource: string) => {
        let page = 1
        const rows: T[] = []

        while (page <= BUNDLE_RESOURCE_MAX_PAGES) {
          const result = await ocotilloDataProvider.getList({
            resource,
            pagination: {
              currentPage: page,
              pageSize: BUNDLE_RESOURCE_PAGE_SIZE,
            },
            meta: {
              params: {
                thing_id: wellId,
              },
            },
          })

          const pageRows = (result.data ?? []) as T[]
          rows.push(...pageRows)

          const reachedEnd =
            pageRows.length < BUNDLE_RESOURCE_PAGE_SIZE ||
            page * BUNDLE_RESOURCE_PAGE_SIZE >= (result.total ?? 0)
          if (reachedEnd) break
          page += 1
        }

        return rows
      }

      const [assetRows, observations, sampleMaps] = await Promise.all([
        fetchThingResource<BaseRecord>('asset').catch((error) => {
          console.warn(`Failed to load assets for well ${wellId}`, error)
          return [] as BaseRecord[]
        }),
        fetchThingResource<Partial<IObservation>>('observation/groundwater-level').catch(
          (error) => {
            console.warn(`Failed to load observations for well ${wellId}`, error)
            return [] as Partial<IObservation>[]
          }
        ),
        fetchSampleMaps(ocotilloDataProvider, model.rows, cache),
      ])

      const assets = await inlineFieldSheetPhotos(assetRows)

      const sampleIds = Array.from(
        new Set(
          waterLevelReadings(observations)
            .slice(0, 2)
            .map((observation) => observation.sample_id)
            .filter((sampleId): sampleId is number => typeof sampleId === 'number')
        )
      )

      const inlineSampleMaps = await fetchSampleMapsByIds(
        ocotilloDataProvider,
        sampleIds,
        cache
      )

      const qrDataUrl = await buildWeaverQrDataUrl(wellDetails.well.name)

      const staffRow = model.rows.find((row) => row.sample_id != null)
      const fieldStaffContact =
        staffRow?.sample_id != null
          ? (sampleMaps.sampleContactsBySampleId[String(staffRow.sample_id)] ??
            (staffRow.water_level_staff_contact as IContact | null | undefined) ??
            undefined)
          : undefined

      return {
        well: wellDetails.well,
        assets,
        contacts: wellDetails.contacts ?? [],
        observations,
        sensorDeployments: buildSensorDeploymentRows(
          (wellDetails.deployments ?? []) as DeploymentLike[],
          (wellDetails.sensors ?? []) as SensorLike[]
        ),
        sampleMethodsBySampleId: inlineSampleMaps.sampleMethodsBySampleId,
        sampleContactsBySampleId: inlineSampleMaps.sampleContactsBySampleId,
        chartSeries: model.chartSeries,
        yearSpan: model.yearSpan,
        qrDataUrl,
        fieldStaffContact,
      }
    },
    [ocotilloDataProvider, canViewConfidential]
  )

  useEffect(() => {
    if (!resolvedIds.length) return

    const missingMapIds = resolvedIds.filter(
      (id) => !mapWellsById[id] && !failedMapWellIds.has(id)
    )
    if (missingMapIds.length === 0) return

    let mounted = true

    const loadMapWells = async () => {
      const results = await Promise.allSettled(
        missingMapIds.map((id) =>
          ocotilloDataProvider.getOne({
            resource: 'thing-well',
            id,
          })
        )
      )
      if (!mounted) return

      const loaded: IWell[] = []
      const failed: number[] = []

      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          loaded.push(result.value.data as IWell)
        } else {
          failed.push(missingMapIds[index])
        }
      })

      if (loaded.length > 0) {
        setMapWellsById((prev) => {
          const next = { ...prev }
          loaded.forEach((well) => {
            next[well.id] = well
          })
          return next
        })
      }

      if (failed.length > 0) {
        setFailedMapWellIds((prev) => {
          const next = new Set(prev)
          failed.forEach((id) => next.add(id))
          return next
        })
      }
    }

    void loadMapWells()

    return () => {
      mounted = false
    }
  }, [resolvedIds, mapWellsById, failedMapWellIds, ocotilloDataProvider])

  useEffect(() => {
    if (!allWells.length) return

    setChips((prev) => {
      let changed = false
      const selectedIds = new Set(
        prev
          .filter((chip) => chip.status === 'resolved' && chip.wellId !== undefined)
          .map((chip) => chip.wellId as number)
      )

      const next = prev.map((chip) => {
        if (chip.status !== 'error') return chip

        const match = resolveWellFromToken(chip.query)
        if (!match || selectedIds.has(match.id)) return chip

        selectedIds.add(match.id)
        changed = true
        return {
          ...chip,
          status: 'resolved' as const,
          wellId: match.id,
        }
      })

      return changed ? next : prev
    })
  }, [allWells, resolveWellFromToken])

  const processPaste = useCallback(async (rawValue = pasteValue) => {
    const lines = parseIds(rawValue)
    if (lines.length === 0) return

    setIsResolvingIds(true)
    try {
      const resolveCandidate = async (token: string): Promise<IWell | undefined> => {
        const fromCache = resolveWellFromToken(token)
        return (
          fromCache ??
          (await resolveTokenByApi(token).catch((error): IWell | undefined => {
            console.warn(`Token resolution failed for "${token}"`, error)
            return undefined
          }))
        )
      }

      const lineResults = await mapWithConcurrency(
        lines,
        TOKEN_RESOLVE_CONCURRENCY,
        (line) => expandPasteLines([line], resolveCandidate)
      )
      const candidates = lineResults.flat()

      upsertWells(candidates.map((entry) => entry.match).filter(Boolean) as IWell[])

      setChips((prev) => {
        const next = [...prev]
        const selectedWellIds = new Set(
          next
            .filter((chip) => chip.status === 'resolved' && chip.wellId !== undefined)
            .map((chip) => chip.wellId as number)
        )

        for (const candidate of candidates) {
          const normalizedToken = normalizeLookupKey(candidate.token)
          const existingIndex = next.findIndex(
            (chip) => normalizeLookupKey(chip.query) === normalizedToken
          )
          const match = candidate.match

          if (existingIndex >= 0) {
            const existingChip = next[existingIndex]
            if (existingChip.status === 'resolved') continue
            if (!match || selectedWellIds.has(match.id)) continue

            selectedWellIds.add(match.id)
            next[existingIndex] = {
              query: candidate.token,
              status: 'resolved',
              wellId: match.id,
            }
            continue
          }

          if (!match) {
            next.push({
              query: candidate.token,
              status: 'error',
            })
            continue
          }

          if (selectedWellIds.has(match.id)) continue

          selectedWellIds.add(match.id)
          next.push({
            query: candidate.token,
            status: 'resolved',
            wellId: match.id,
          })
        }

        return next
      })
    } catch (error) {
      console.warn('Failed to resolve pasted well names', error)
      notify?.({
        type: 'error',
        message: 'Well name resolution failed',
        description:
          'The pasted names could not be resolved. Check the network response and try again.',
      })
    } finally {
      setIsResolvingIds(false)
    }
  }, [
    mapWithConcurrency,
    notify,
    pasteValue,
    resolveTokenByApi,
    resolveWellFromToken,
    upsertWells,
  ])

  const addFromSearch = (well: IWell | null) => {
    if (!well) return
    if (chips.find((chip) => chip.wellId === well.id)) return

    setChips((prev) => [
      ...prev,
      {
        query: String(well.name ?? well.id),
        status: 'resolved',
        wellId: well.id,
      },
    ])
  }

  const removeChip = (query: string) => {
    setChips((prev) => prev.filter((chip) => chip.query !== query))
  }

  const generateBatch = async () => {
    if (resolvedIds.length === 0) return

    setIsGenerating(true)
    setProgress(0)
    const baseFilename = safeFilenamePrefix(filename)
    const sampleCache = createSampleCache(ocotilloDataProvider)

    try {
      const results = await mapWithConcurrency(
        resolvedIds,
        BUNDLE_FETCH_CONCURRENCY,
        async (id) => {
          try {
            return {
              status: 'fulfilled' as const,
              id,
              value: await fetchBundle(id, sampleCache),
            }
          } catch (error) {
            return {
              status: 'rejected' as const,
              id,
              reason: error,
            }
          }
        }
      )

      const { loadedByWellId, failedIds } = selectBundleResults(results)

      if (loadedByWellId.size > 0) {
        setBundlesByWellId((prev) => {
          const next = { ...prev }
          loadedByWellId.forEach((bundle, wellId) => {
            next[wellId] = bundle
          })
          return next
        })
      }

      const skippedWellNames = failedIds
        .map((id) => resolvedNameById.get(id) ?? String(id))
        .join(', ')

      if (failedIds.length > 0) {
        setChips((prev) => markBundleFailures(prev, failedIds))
      }

      const bundlesForExport = resolvedIds
        .map((id) => loadedByWellId.get(id))
        .filter(Boolean) as WellBundle[]

      if (bundlesForExport.length === 0) {
        notifyBatch?.({
          type: 'error',
          message: 'Batch export data load failed',
          description: `No wells could be prepared for PDF export (${skippedWellNames} failed).`,
        })
        return
      }

      if (failedIds.length > 0) {
        notifyBatch?.({
          type: 'warning',
          message: 'Some wells were skipped',
          description: `Skipped ${failedIds.length} ${
            failedIds.length === 1 ? 'well' : 'wells'
          }: ${skippedWellNames}.`,
        })
      }

      const mapsQrDataUrlByWellId = Object.fromEntries(
        await Promise.all(
          bundlesForExport.map(async (bundle) => [
            bundle.well.id,
            await buildWellMapsQrDataUrl(bundle.well),
          ])
        )
      ) as Record<number, string | null>

      const html = buildFieldSheetHtmlDocuments(
        bundlesForExport.map((bundle) => {
          const snapshot = buildSnapshotFromBundle(bundle)
          snapshot.mapsQrDataUrl = mapsQrDataUrlByWellId[bundle.well.id] ?? null
          return buildWellFieldSheetHtmlArgs(snapshot, {
            includeOwnerPage,
            includeConfidentialContacts: canViewConfidential,
            title: baseFilename,
          })
        })
      )
      const { pdf } = await renderHtmlToPdf(html)

      downloadPdfBytes(pdf, `${baseFilename}.pdf`)
      setProgress(100)

      notifyBatch?.({
        type: 'success',
        message: 'Batch export complete',
        description: `Generated 1 PDF file with ${bundlesForExport.length} ${
          bundlesForExport.length === 1 ? 'field sheet' : 'field sheets'
        }.`,
      })
      setExportOpen(false)
    } catch {
      notifyBatch?.({
        type: 'error',
        message: 'Batch PDF generation failed',
      })
    } finally {
      setIsGenerating(false)
      setProgress(0)
    }
  }

  const downloadWellFieldSheet = async (wellId: number) => {
    if (chipDownloadInFlight.current) return
    chipDownloadInFlight.current = true
    setDownloadingWellId(wellId)

    try {
      const bundle =
        bundlesByWellId[wellId] ??
        (await fetchBundle(wellId, createSampleCache(ocotilloDataProvider)))

      const snapshot = buildSnapshotFromBundle(bundle)
      snapshot.mapsQrDataUrl = await buildWellMapsQrDataUrl(bundle.well)

      const filename = buildPdfFilename(bundle.well)
      const html = buildFieldSheetHtmlDocument(
        buildWellFieldSheetHtmlArgs(snapshot, {
          includeOwnerPage,
          includeConfidentialContacts: canViewConfidential,
          title: filename,
        })
      )
      const { pdf } = await renderHtmlToPdf(html)
      downloadPdfBytes(pdf, filename)
    } catch {
      notifyBatch?.({
        type: 'error',
        message: 'Field sheet download failed',
        description: resolvedNameById.get(wellId) ?? String(wellId),
      })
    } finally {
      chipDownloadInFlight.current = false
      setDownloadingWellId(null)
    }
  }

  return (
    <List
      title={
        <Box>
          <Typography variant="h3" fontWeight={700}>
            Field Sheets
          </Typography>
          <Typography variant="body1" sx={{ maxWidth: '85ch', mt: 0.5, color: 'text.secondary' }}>
            Paste well names, search wells, and generate field sheet PDFs in one run.
          </Typography>
        </Box>
      }
      breadcrumb={<AppBreadcrumb />}
      headerButtons={() => <></>}
      wrapperProps={{
        elevation: 0,
        sx: { backgroundColor: 'background.wrapper', boxShadow: 'none', borderRadius: 1, padding: 0 },
      }}
      headerProps={{
        sx: {
          pt:1,
          flexDirection: { xs: 'column', md: 'row' },
          alignItems: { xs: 'flex-start', md: 'center' },
          '.MuiCardHeader-action': { alignSelf: { xs: 'flex-end', md: 'flex-start' }, mt: { xs: 1, md: 0.5 }, mr: 0 },
        },
      }}
      contentProps={{ sx: { pt: 1 } }}
    >
      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 680px', gap: 3 }}>
        <Stack spacing={2}>
          <Paper elevation={0}>
            <Box
              sx={{
                bgcolor: '#f0f3f7',
                borderBottom: '1px solid',
                borderColor: 'divider',
                px: 2,
                py: 1,
                display: 'flex',
                alignItems: 'center',
                gap: 1,
              }}
            >
              <ContentPaste sx={{ fontSize: 16, color: 'primary.main' }} />
              <Typography variant="overline" sx={{ color: 'primary.main' }}>
                Paste Well Names
              </Typography>
            </Box>
            <Box sx={{ p: 2 }}>
              <TextField
                multiline
                rows={4}
                fullWidth
                value={pasteValue}
                onChange={(e) => setPasteValue(e.target.value)}
                onPaste={(e) => {
                  const pastedText = e.clipboardData.getData('text')
                  if (!pastedText.trim()) return
                  void processPaste(pastedText)
                }}
                placeholder={'AB-0001\nAB-0002\nAB-0003'}
                size="small"
              />
              <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1 }}>
                <Button
                  variant="contained"
                  size="small"
                  sx={{
                    minHeight: 28,
                    px: 1.25,
                    py: 0.25,
                    fontSize: '0.75rem',
                  }}
                  disabled={!pasteValue.trim() || isResolvingIds}
                  onClick={() => {
                    void processPaste()
                  }}
                  startIcon={<FactCheck />}
                >
                  {isResolvingIds ? 'Resolving...' : 'Resolve Names'}
                </Button>
              </Box>
            </Box>
          </Paper>

          <Paper elevation={0}>
            <Box
              sx={{
                bgcolor: '#f0f3f7',
                borderBottom: '1px solid',
                borderColor: 'divider',
                px: 2,
                py: 1,
                display: 'flex',
                alignItems: 'center',
                gap: 1,
              }}
            >
              <Search sx={{ fontSize: 16, color: 'primary.main' }} />
              <Typography variant="overline" sx={{ color: 'primary.main' }}>
                Search and Add
              </Typography>
            </Box>
            <Box sx={{ p: 2 }}>
              <Autocomplete
                {...searchAutocompleteProps}
                options={(
                  (searchAutocompleteProps.options ?? []) as readonly IWell[]
                ).filter((well) => !selectedWellIds.has(well.id))}
                loading={Boolean(searchAutocompleteProps.loading)}
                getOptionLabel={(well: any) => well.name ?? ''}
                filterOptions={(options) => options}
                onChange={(_, value: any) => addFromSearch(value)}
                renderOption={(props, option: any) => (
                  <Box component="li" {...props} sx={{ gap: 1.5 }}>
                    <Typography variant="body2">
                      {option.name}
                    </Typography>
                  </Box>
                )}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    size="small"
                    placeholder="Search by thing name"
                  />
                )}
              />
            </Box>
          </Paper>

          <Paper elevation={0}>
            <Box
              sx={{
                bgcolor: '#f0f3f7',
                borderBottom: '1px solid',
                borderColor: 'divider',
                px: 2,
                py: 1,
                display: 'flex',
                alignItems: 'center',
                gap: 1,
              }}
            >
              <Checklist sx={{ fontSize: 16, color: 'primary.main' }} />
              <Typography variant="overline" sx={{ color: 'primary.main' }}>
                Selected Wells
              </Typography>
              {chips.length > 0 && (
                <Typography variant="caption" color="text.secondary" sx={{ ml: 0.5 }}>
                  {formatWellChipSummary(chipSummary)}
                </Typography>
              )}
            </Box>

            {notFoundChips.length > 0 && (
              <Alert
                severity="error"
                variant="outlined"
                sx={{ mx: 2, mt: 2, fontSize: '0.8rem', borderRadius: 1 }}
              >
                {notFoundChips.length} name{notFoundChips.length > 1 ? 's' : ''} not
                found: <strong>{notFoundChips.map((chip) => chip.query).join(', ')}</strong>
              </Alert>
            )}

            {loadFailedChips.length > 0 && (
              <Alert
                severity="error"
                variant="outlined"
                sx={{ mx: 2, mt: 2, fontSize: '0.8rem', borderRadius: 1 }}
              >
                {loadFailedChips.length} well{loadFailedChips.length > 1 ? 's' : ''} could
                not be loaded: <strong>{loadFailedChips.map((chip) => chip.query).join(', ')}</strong>
              </Alert>
            )}

            <Box sx={{ p: 2, minHeight: 72 }}>
              {chips.length === 0 ? (
                <Typography
                  variant="body2"
                  color="text.secondary"
                  fontStyle="italic"
                  textAlign="center"
                  sx={{ py: 2 }}
                >
                  No wells selected yet
                </Typography>
              ) : (
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                  {chips.map((chip) => (
                    <Chip
                      key={chip.query}
                      label={
                        chip.status === 'resolved' && chip.wellId !== undefined ? (
                          <Box
                            component="span"
                            sx={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 0.5,
                            }}
                          >
                            {formatWellChipLabel(
                              chip,
                              wellsById.get(chip.wellId)?.name
                            )}
                            <IconButton
                              size="small"
                              component="span"
                              aria-label="Download field sheet"
                              disabled={downloadingWellId !== null}
                              onClick={(event) => {
                                event.stopPropagation()
                                void downloadWellFieldSheet(chip.wellId!)
                              }}
                              sx={{ p: 0.25, ml: 0.25, color: 'inherit' }}
                            >
                              <FileDownload sx={{ fontSize: 14 }} />
                            </IconButton>
                          </Box>
                        ) : (
                          formatWellChipLabel(
                            chip,
                            chip.wellId !== undefined
                              ? wellsById.get(chip.wellId)?.name
                              : undefined
                          )
                        )
                      }
                      onDelete={() => removeChip(chip.query)}
                      onClick={
                        chip.status === 'resolved' && chip.wellId !== undefined
                          ? () => {
                              void downloadWellFieldSheet(chip.wellId!)
                            }
                          : undefined
                      }
                      size="small"
                      sx={{
                        bgcolor:
                          chip.status === 'error'
                            ? '#fdf2f2'
                            : chip.status === 'load_failed'
                              ? '#fff7e6'
                              : '#eaf0f6',
                        border: `1px solid ${
                          chip.status === 'error'
                            ? '#f1a9a0'
                            : chip.status === 'load_failed'
                              ? '#e6b566'
                              : '#aec6e0'
                        }`,
                        color:
                          chip.status === 'error'
                            ? 'error.main'
                            : chip.status === 'load_failed'
                              ? 'warning.main'
                              : 'primary.main',
                        '& .MuiChip-deleteIcon': {
                          color: 'inherit',
                          opacity: 0.55,
                          '&:hover': { color: 'inherit', opacity: 1 },
                        },
                      }}
                    />
                  ))}
                </Box>
              )}
            </Box>

            {chips.length > 0 && (
              <>
                <Divider />
                <Box
                  sx={{
                    px: 2,
                    py: 1.25,
                    bgcolor: '#f8f9fb',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Typography variant="caption" color="text.secondary" fontStyle="italic">
                      {resolvedIds.length} ready for export
                    </Typography>
                    <Tooltip title="Clear all">
                      <IconButton
                        size="small"
                        onClick={() => {
                          setChips([])
                        }}
                        sx={{ color: 'text.secondary' }}
                      >
                        <DeleteOutline fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Box>
                  <Button
                    variant="contained"
                    size="small"
                    sx={{
                      minHeight: 28,
                      px: 1.25,
                      py: 0.25,
                      fontSize: '0.75rem',
                    }}
                    disabled={
                      resolvedIds.length === 0 ||
                      isGenerating
                    }
                    onClick={() => setExportOpen(true)}
                    startIcon={<FileDownload />}
                  >
                    Export Field Sheets
                  </Button>
                </Box>
              </>
            )}
          </Paper>
        </Stack>

        <Stack spacing={2}>
          <Paper elevation={0}>
            <Box sx={{ p: 2 }}>
              <BatchRouteMap wells={mapPreviewWells} />
            </Box>
          </Paper>
        </Stack>
      </Box>

      <ExportDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        onGenerate={generateBatch}
        isGenerating={isGenerating}
        progress={progress}
        rows={resolvedSelections}
        resolvedCount={resolvedIds.length}
        filename={filename}
        setFilename={setFilename}
        includeOwnerPage={includeOwnerPage}
        setIncludeOwnerPage={setIncludeOwnerPage}
      />
    </List>
  )
}
