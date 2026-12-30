import type { IWell } from '@/interfaces/ocotillo'
import type {
  WellBundle,
  WellChipState,
} from '@/interfaces/ocotillo/IWellBatchExport'
import type { IHydrographDatasource } from '@/interfaces/st2'
import type {
  CompilationRow,
  WellCompilationSnapshot,
} from '@/hooks/useWellCompilationData'

export const leadingWellToken = (value: string) => {
  const trimmed = value.trim()
  if (!trimmed) return ''

  const firstToken = trimmed.match(/^\S+/)?.[0] ?? ''
  return firstToken.trim()
}

export const parseIds = (raw: string) =>
  raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

export type PasteCandidate = {
  token: string
  match?: IWell
}

export const expandPasteLines = async (
  lines: readonly string[],
  resolveToken: (token: string) => Promise<IWell | undefined>
): Promise<PasteCandidate[]> => {
  const candidates: PasteCandidate[] = []

  for (const line of lines) {
    const wholeLineMatch = await resolveToken(line)
    if (wholeLineMatch) {
      candidates.push({ token: line, match: wholeLineMatch })
      continue
    }

    if (line.includes(',')) {
      for (const part of line
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean)) {
        let match = await resolveToken(part)
        let token = part
        if (!match && /\s/.test(part)) {
          const lead = leadingWellToken(part)
          if (lead !== part) {
            const leadMatch = await resolveToken(lead)
            if (leadMatch) {
              match = leadMatch
              token = lead
            }
          }
        }
        candidates.push({ token, match })
      }
      continue
    }

    const lead = leadingWellToken(line)
    if (lead && lead !== line) {
      const leadMatch = await resolveToken(lead)
      if (leadMatch) {
        candidates.push({ token: lead, match: leadMatch })
        continue
      }
    }

    candidates.push({ token: line })
  }

  return candidates
}

export type BundleResult<T> =
  | { status: 'fulfilled'; id: number; value: T }
  | { status: 'rejected'; id: number; reason: unknown }

export const selectBundleResults = <T,>(results: readonly BundleResult<T>[]) => {
  const loadedByWellId = new Map<number, T>()
  const failedIds: number[] = []

  results.forEach((result) => {
    if (result.status === 'fulfilled') {
      loadedByWellId.set(result.id, result.value)
    } else {
      failedIds.push(result.id)
    }
  })

  return { loadedByWellId, failedIds, skippedIds: [...failedIds] }
}

export const markBundleFailures = (
  chips: readonly WellChipState[],
  failedIds: readonly number[]
): WellChipState[] => {
  const failed = new Set(failedIds)
  return chips.map((chip) =>
    chip.status === 'resolved' &&
    chip.wellId !== undefined &&
    failed.has(chip.wellId)
      ? { query: chip.query, status: 'load_failed' }
      : chip
  )
}

export const formatWellChipLabel = (
  chip: WellChipState,
  resolvedName?: string
) => {
  if (chip.status === 'resolved') return resolvedName ?? chip.query
  return `${chip.query} · ${
    chip.status === 'load_failed' ? 'load failed' : 'not found'
  }`
}

export type WellChipSummary = {
  resolvedCount: number
  notFoundCount: number
  loadFailedCount: number
}

export const summarizeWellChips = (
  chips: readonly WellChipState[]
): WellChipSummary =>
  chips.reduce<WellChipSummary>(
    (summary, chip) => {
      if (chip.status === 'resolved') summary.resolvedCount += 1
      else if (chip.status === 'load_failed') summary.loadFailedCount += 1
      else summary.notFoundCount += 1
      return summary
    },
    { resolvedCount: 0, notFoundCount: 0, loadFailedCount: 0 }
  )

export const formatWellChipSummary = (summary: WellChipSummary) => {
  const parts = [`${summary.resolvedCount} resolved`]
  if (summary.notFoundCount > 0) {
    parts.push(`${summary.notFoundCount} unresolved`)
  }
  if (summary.loadFailedCount > 0) {
    parts.push(`${summary.loadFailedCount} failed to load`)
  }
  return parts.join(' and ')
}

export const normalizeLookupKey = (value: string) =>
  value
    .normalize('NFKC')
    .trim()
    .replace(/^['\"]+|['\"]+$/g, '')
    .replace(/\s+/g, ' ')
    .toUpperCase()

export const compactLookupKey = (value: string) =>
  normalizeLookupKey(value).replace(/[^A-Z0-9]/g, '')

export const buildWellLookup = (wells: IWell[]) => {
  const lookup = new Map<string, IWell>()

  wells.forEach((well) => {
    const name = String(well.name ?? '')
    if (!name.trim()) return

    const normalizedName = normalizeLookupKey(name)
    lookup.set(normalizedName, well)

    const compactName = compactLookupKey(name)
    if (compactName && compactName !== normalizedName) {
      lookup.set(compactName, well)
    }
  })

  return lookup
}

export const buildSnapshotFromBundle = (
  bundle: WellBundle
): WellCompilationSnapshot => ({
  well: bundle.well,
  details: undefined,
  rows: bundle.observations as unknown as CompilationRow[],
  chartSeries: (bundle.chartSeries ?? []) as IHydrographDatasource[],
  yearSpan: bundle.yearSpan ?? '',
  contacts: bundle.contacts,
  assets: bundle.assets,
  sensorDeployments: bundle.sensorDeployments,
  sampleMethodsBySampleId: bundle.sampleMethodsBySampleId,
  sampleContactsBySampleId: bundle.sampleContactsBySampleId,
  fieldStaffContact: bundle.fieldStaffContact,
  qrDataUrl: bundle.qrDataUrl ?? undefined,
  mapsQrDataUrl: null,
  isLoading: false,
  progress: 100,
})

export const buildBatchFilename = (date: Date = new Date()) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `FieldSheets_Batch_${year}-${month}-${day}`
}

export const sanitizeFilenamePart = (value: string) =>
  value
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')

export const safeFilenamePrefix = (value: string) =>
  sanitizeFilenamePart(value) || buildBatchFilename()
