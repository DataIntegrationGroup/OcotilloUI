import type { IContact, IWell } from '@/interfaces/ocotillo'
import type { SensorDeploymentRow } from '@/utils'
import { formatAddress, formatAppDate } from '@/utils'

export const renderValue = (value: unknown) => {
  if (value == null || value === '') return '-'
  return String(value)
}

export const formatNumeric = (
  value: number | null | undefined,
  fractionDigits = 2
): string => {
  if (value == null || Number.isNaN(value)) return '-'
  return value.toFixed(fractionDigits)
}

export const siteNameFromAlternateIds = (well: IWell): string => {
  const preferred =
    well.alternate_ids?.find(
      (alt) =>
        alt.relation?.toLowerCase() === 'same_as' &&
        alt.alternate_organization?.toLowerCase() === 'nmbgmr'
    )?.alternate_id ?? null

  return preferred ?? well.alternate_ids?.[0]?.alternate_id ?? '-'
}

export const notesToText = (
  notes: Array<{ content?: string | null; created_at?: string | null } | null | undefined>,
  options?: {
    sortByCreatedAt?: boolean
    compact?: boolean
  }
) => {
  const values = [...notes]
    .filter(Boolean)
    .sort((a, b) => {
      if (!options?.sortByCreatedAt) return 0
      const aTime = a?.created_at ? new Date(a.created_at).getTime() : 0
      const bTime = b?.created_at ? new Date(b.created_at).getTime() : 0
      return aTime - bTime
    })
    .map((note) =>
      note?.content
        ?.replace(/\s+/g, options?.compact ? ' ' : ' ')
        .trim()
    )
    .filter((value): value is string => Boolean(value))

  if (values.length === 0) return '-'

  return options?.compact ? values.join(' | ') : values.join('\n')
}

export const locationNotesText = (well: IWell) =>
  notesToText(
    (well.current_location?.properties?.notes ?? []).filter(
      (note: any) => note?.note_type === 'General'
    )
  )

export const contactEmail = (contact?: IContact) => contact?.emails?.[0]?.email ?? '-'

export const contactAddress = (contact?: IContact) => {
  const address = contact?.addresses?.[0]
  return address ? formatAddress(address) : '-'
}

export const equipmentNotesText = (rows: SensorDeploymentRow[]) => {
  const notes = rows
    .map((row) => row.notes?.trim())
    .filter((note): note is string => Boolean(note && note !== '-'))
  return notes.length > 0 ? Array.from(new Set(notes)).join('\n') : '-'
}

export const equipmentNoteRows = (rows: SensorDeploymentRow[]) => {
  const notes = rows
    .map((row) => row.notes?.trim())
    .filter((note): note is string => Boolean(note && note !== '-'))

  const uniqueNotes = Array.from(new Set(notes))

  return uniqueNotes.length > 0
    ? uniqueNotes.map((note) => ({ note }))
    : [{ note: '-' }]
}

export const splitSiteNote = (content?: string | null) => {
  const normalized = content?.replace(/\s+/g, ' ').trim() ?? ''
  if (!normalized) return null

  const match = normalized.match(/^(\d{4}-\d{2}-\d{2})\s*:\s*(.+)$/)
  if (!match) {
    return {
      date: '-',
      sortDate: null,
      note: normalized,
    }
  }

  return {
    date: formatAppDate(match[1]),
    sortDate: new Date(`${match[1]}T12:00:00Z`).getTime(),
    note: match[2].trim() || normalized,
  }
}
