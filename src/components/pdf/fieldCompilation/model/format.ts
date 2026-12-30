import { APP_TIMEZONE } from '@/config/time'
import type { IContact, IObservation, IWell } from '@/interfaces/ocotillo'
import type { SensorDeploymentRow } from '@/utils/SensorDeploymentRows'
import { formatPhone } from '@/utils/FormatPhone'
import { GROUNDWATER_LEVEL_PARAMETER_NAME } from '@/utils/groundwaterLevelParameter'

export const isNum = (v: unknown): v is number => typeof v === 'number' && !Number.isNaN(v)

export const fixed = (v: unknown, digits = 2): string => (isNum(v) ? v.toFixed(digits) : '')

export const sourceUnitOf = (unit: string | null | undefined): string | null => {
  const u = (unit ?? '').trim()
  if (!u) return null
  if (/^(ft|feet|foot|ftbgs)$/i.test(u)) return 'ft'
  if (/^(m|meters?|metres?)$/i.test(u)) return 'm'
  return u
}

export const unitOf = (unit: string | null | undefined): string =>
  sourceUnitOf(unit) ?? 'ft'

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

export const cardPhone = (contact?: IContact): string => phoneOf(contact) || mobileOf(contact)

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

export const wiInt = (v: unknown): string => {
  if (v == null) return ''
  const str = String(v).trim()
  if (!str) return ''
  const n = Number(str)
  return Number.isFinite(n) ? String(Math.trunc(n)) : ''
}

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

export const measuringNotesText = (well: IWell): string =>
  ((well.measuring_notes ?? []) as NoteLike[])
    .filter(Boolean)
    .map((note) => note?.content?.replace(/\s+/g, ' ').trim())
    .filter((value): value is string => Boolean(value))
    .join('\n')

export const newestFirst = (observations: readonly Partial<IObservation>[]) =>
  [...observations]
    .filter((o) => o.observation_datetime)
    .sort(
      (a, b) =>
        new Date(b.observation_datetime!).getTime() - new Date(a.observation_datetime!).getTime()
    )

export const convertLengthUnit = (value: number | null, from: string, to: string): number | null => {
  if (value == null) return null
  if (from === to) return value
  if (from === 'ft' && to === 'm') return value * 0.3048
  if (from === 'm' && to === 'ft') return value / 0.3048
  return value
}

export const canConvertLength = (from: string, to: string): boolean =>
  from === to || (from === 'ft' && to === 'm') || (from === 'm' && to === 'ft')

export const depthCellText = (
  value: number | null,
  sourceUnit: string | null | undefined,
  depthUnit: string,
): string => {
  if (value == null) return ''
  const from = sourceUnitOf(sourceUnit)
  if (!from) return fixed(value)
  if (canConvertLength(from, depthUnit)) {
    return fixed(convertLengthUnit(value, from, depthUnit))
  }
  return `${fixed(value)} ${from}`
}

export const isGroundwaterObservation = (o: Partial<IObservation>): boolean => {
  const flatName = (o as { parameter_name?: string | null }).parameter_name
  return (
    o.observed_property === GROUNDWATER_LEVEL_PARAMETER_NAME ||
    o.parameter?.parameter_name === GROUNDWATER_LEVEL_PARAMETER_NAME ||
    flatName === GROUNDWATER_LEVEL_PARAMETER_NAME
  )
}

export const dtwBelowMp = (o: Partial<IObservation>): number | null => {
  if (isNum(o.depth_to_water_bgs) && isNum(o.measuring_point_height))
    return o.depth_to_water_bgs + o.measuring_point_height
  if (!isNum(o.depth_to_water_bgs) && isGroundwaterObservation(o) && isNum(o.value))
    return o.value
  return null
}

export const recIntervalIsHourly = (row: SensorDeploymentRow): boolean => {
  const units = row.recording_interval_units ?? ''
  return row.recording_interval != null && row.recording_interval !== '' && /^h(ou)?rs?|^hours?$/i.test(units.trim())
}

export const recIntervalHours = (row: SensorDeploymentRow): string =>
  recIntervalIsHourly(row) ? text(row.recording_interval) : text(row.recording_interval_display)

export const splitSiteNote = (content?: string | null) => {
  const normalized = content?.replace(/\s+/g, ' ').trim() ?? ''
  if (!normalized) return null
  const m = normalized.match(/^(\d{4}-\d{2}-\d{2})\s*:\s*(.+)$/)
  return m
    ? { date: formatSheetDate(m[1]), sort: new Date(`${m[1]}T12:00:00Z`).getTime(), note: m[2].trim() }
    : { date: '', sort: null as number | null, note: normalized }
}

export const yearSpanOf = (
  observations: readonly Partial<IObservation>[],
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
