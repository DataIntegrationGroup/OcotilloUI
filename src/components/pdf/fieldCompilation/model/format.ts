/**
 * Shared value formatting for both sheet pages (field sheet and owner
 * leave-behind). Pure; no react-pdf, no I/O.
 */
import { APP_TIMEZONE } from '@/config/time'
import type { IContact, IObservation, IWell } from '@/interfaces/ocotillo'
import type { SensorDeploymentRow } from '@/utils'
import { formatPhone } from '@/utils/FormatPhone'

export const isNum = (v: unknown): v is number => typeof v === 'number' && !Number.isNaN(v)

export const fixed = (v: unknown, digits = 2): string => (isNum(v) ? v.toFixed(digits) : '')

/**
 * Unit as printed: the source record's `*_unit` / `unit`, normalized
 * (`ftbgs` is still feet), falling back to 'ft' when the record has none.
 */
export const unitOf = (unit: string | null | undefined): string => {
  const u = (unit ?? '').trim()
  if (!u) return 'ft'
  if (/^(ft|feet|foot|ftbgs)$/i.test(u)) return 'ft'
  if (/^(m|meters?|metres?)$/i.test(u)) return 'm'
  return u
}

export const text = (v: unknown): string => {
  if (v == null) return ''
  const str = String(v).trim()
  return str === '-' ? '' : str
}

export const siteNameOf = (well: IWell): string =>
  text(
    well.alternate_ids?.find(
      (alt) =>
        alt.relation?.toLowerCase() === 'same_as' &&
        alt.alternate_organization?.toLowerCase() === 'nmbgmr'
    )?.alternate_id ?? well.alternate_ids?.[0]?.alternate_id
  )

// Same pick as well-show.tsx (NMOSE + OSEPOD); any NMOSE id is the fallback.
export const oseOf = (well: IWell): string => {
  const ose = (well.alternate_ids ?? []).filter((alt) => alt?.alternate_organization === 'NMOSE')
  return text((ose.find((alt) => alt.relation === 'OSEPOD') ?? ose[0])?.alternate_id)
}

const isMobile = (type?: string | null) => /mobile|cell/i.test(type ?? '')

export const phoneOf = (contact?: IContact): string => {
  const p = contact?.phones?.find((ph) => ph?.phone_number?.trim() && !isMobile(ph.phone_type))
  return p ? formatPhone(p.phone_number.trim()) : ''
}

export const mobileOf = (contact?: IContact): string => {
  const p = contact?.phones?.find((ph) => ph?.phone_number?.trim() && isMobile(ph.phone_type))
  return p ? formatPhone(p.phone_number.trim()) : ''
}

export const emailOf = (contact?: IContact): string => text(contact?.emails?.[0]?.email)

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/

export const formatSheetDate = (value: string | Date | null | undefined): string => {
  if (!value) return ''
  let d: Date
  if (typeof value === 'string') {
    const m = value.match(DATE_ONLY)
    d = m
      ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12))
      : new Date(value)
  } else {
    d = value
  }
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('en-US', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
}



/**
 * Water-level setting as printed (BDMS-1583 contract): integers only — no
 * decimals, no separators, no units. '' when the value is absent or not a
 * finite number, so the pair simply does not print.
 */
export const wiInt = (v: unknown): string => {
  if (v == null) return ''
  const str = String(v).trim()
  if (!str) return ''
  const n = Number(str)
  return Number.isFinite(n) ? String(Math.trunc(n)) : ''
}

/** Mic Gain prints On / Off, never the raw bit (1 / '1' also count as on). */
export const wiMicGain = (v: unknown): string => {
  if (v == null) return ''
  if (v === true || v === 1 || v === '1') return 'On'
  if (v === false || v === 0 || v === '0') return 'Off'
  return ''
}

export const grouped = (v: unknown): string => {
  if (!isNum(v)) return ''
  const str = Number.isInteger(v) ? String(v) : v.toFixed(2)
  return str.includes('.') ? str : str.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

export const plainInt = (v: unknown): string => (isNum(v) ? v.toFixed(0) : '')

export type NoteLike = { content?: string | null; note_type?: string | null } | null | undefined

export const locationNotesOfType = (well: IWell, noteType: string): string =>
  ((well.current_location?.properties?.notes ?? []) as NoteLike[])
    .filter((note) => note?.note_type === noteType)
    .map((note) => note?.content?.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')

export const newestFirst = (observations: readonly Partial<IObservation>[]) =>
  [...observations]
    .filter((o) => o.observation_datetime)
    .sort(
      (a, b) =>
        new Date(b.observation_datetime!).getTime() - new Date(a.observation_datetime!).getTime()
    )

export const dtwBelowMp = (o: Partial<IObservation>): number | null =>
  isNum(o.depth_to_water_bgs) && isNum(o.measuring_point_height)
    ? o.depth_to_water_bgs + o.measuring_point_height
    : null

export const recIntervalHours = (row: SensorDeploymentRow): string => {
  const units = row.recording_interval_units ?? ''
  if (row.recording_interval != null && row.recording_interval !== '' && /^h(ou)?rs?|^hours?$/i.test(units.trim()))
    return text(row.recording_interval)
  return text(row.recording_interval_display)
}

export const splitSiteNote = (content?: string | null) => {
  const normalized = content?.replace(/\s+/g, ' ').trim() ?? ''
  if (!normalized) return null
  const m = normalized.match(/^(\d{4}-\d{2}-\d{2})\s*:\s*(.+)$/)
  return m
    ? { date: formatSheetDate(m[1]), sort: new Date(`${m[1]}T12:00:00Z`).getTime(), note: m[2].trim() }
    : { date: '', sort: null as number | null, note: normalized }
}
