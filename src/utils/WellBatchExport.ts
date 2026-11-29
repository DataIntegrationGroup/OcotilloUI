import type { IWell } from '@/interfaces/ocotillo'

const extractLeadingWellName = (value: string) => {
  const trimmed = value.trim()
  if (!trimmed) return ''

  const firstToken = trimmed.match(/^\S+/)?.[0] ?? ''
  return firstToken.trim()
}

export const parseIds = (raw: string) =>
  raw
    .split(/[,\r\n]+/)
    .map((s) => extractLeadingWellName(s))
    .filter(Boolean)

export const normalizeLookupKey = (value: string) =>
  value
    .normalize('NFKC')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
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

/**
 * YYYY-MM-DD in the user's local time zone. `toISOString()` is UTC, so an
 * evening export was named with tomorrow's date while the sheet printed today.
 */
export const localDateStamp = (date: Date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`

export const buildBatchFilename = (date: Date = new Date()) =>
  `FieldSheets_Batch_${localDateStamp(date)}`

export const sanitizeFilenamePart = (value: string) =>
  value
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')

export const safeFilenamePrefix = (value: string) =>
  sanitizeFilenamePart(value) || buildBatchFilename()
