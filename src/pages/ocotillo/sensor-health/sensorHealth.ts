/**
 * Sensor health: one row per active deployment, three checks every sensor
 * gets, whatever its vendor.
 *
 * Nothing here branches on sensor type. A vendor adapter (API side, not built
 * yet) fills in a `SensorHealthRow`; anything vendor-specific beyond the three
 * checks travels as plain `vendorExtras` label/value pairs.
 */

export const SHOW_SENSOR_HEALTH =
  import.meta.env.DEV === true || import.meta.env.VITE_APP_ENV === 'preview'

export type HealthStatus = 'ok' | 'warning' | 'critical' | 'unknown'

/** Worst first. `unknown` sorts after `ok`: no signal is not a problem. */
const STATUS_RANK: Record<HealthStatus, number> = {
  critical: 0,
  warning: 1,
  ok: 2,
  unknown: 3,
}

export interface VendorExtra {
  label: string
  value: string
}

export interface DailyCount {
  /** ISO date, YYYY-MM-DD. */
  date: string
  received: number
}

export interface SensorHealthRow {
  deploymentId: number
  thingId: number | null
  pointId: string
  /** Sensor type as the lexicon names it. Display only. */
  sensorType: string
  serialNo: string
  installedOn: string | null
  /** How often the sensor should deliver a reading, in minutes. */
  reportingIntervalMinutes: number
  lastDataAt: string | null
  batteryPercent: number | null
  /** The adapter's verdict on recent readings. `null` when it can't tell. */
  dataStatus: Exclude<HealthStatus, 'unknown'> | null
  dataMessage: string | null
  /** Optional hint for the field crew, supplied per sensor type. */
  nextStep: string | null
  vendorName: string
  vendorUrl: string | null
  vendorExtras: VendorExtra[]
  /** Readings received per day, oldest first. */
  dailyCounts: DailyCount[]
}

export interface CheckResult {
  key: 'reporting' | 'battery' | 'data'
  label: string
  status: HealthStatus
  message: string
}

export const BATTERY_WARN_PERCENT = 30
export const BATTERY_CRITICAL_PERCENT = 15
/** Missed delivery intervals before a sensor is late, then silent. */
export const REPORTING_WARN_INTERVALS = 2
export const REPORTING_CRITICAL_INTERVALS = 6

const MINUTE_MS = 60_000

export function formatInterval(minutes: number): string {
  if (minutes % (60 * 24) === 0) {
    const days = minutes / (60 * 24)
    return days === 1 ? 'day' : `${days} days`
  }
  if (minutes % 60 === 0) return `${minutes / 60} h`
  return `${minutes} min`
}

export function formatElapsed(fromIso: string, now: Date): string {
  const minutes = Math.max(
    0,
    Math.round((now.getTime() - new Date(fromIso).getTime()) / MINUTE_MS)
  )
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} h ago`
  return `${Math.round(hours / 24)} days ago`
}

export function checkReporting(
  row: Pick<SensorHealthRow, 'lastDataAt' | 'reportingIntervalMinutes'>,
  now: Date
): CheckResult {
  const base = { key: 'reporting' as const, label: 'Reporting' }
  const every = formatInterval(row.reportingIntervalMinutes)
  if (!row.lastDataAt) {
    return { ...base, status: 'critical', message: 'No data received yet.' }
  }
  const elapsed =
    (now.getTime() - new Date(row.lastDataAt).getTime()) / MINUTE_MS
  const intervals = elapsed / row.reportingIntervalMinutes
  const ago = formatElapsed(row.lastDataAt, now)
  if (intervals > REPORTING_CRITICAL_INTERVALS) {
    return {
      ...base,
      status: 'critical',
      message: `Not reporting. Last reading ${ago}, expected every ${every}.`,
    }
  }
  if (intervals > REPORTING_WARN_INTERVALS) {
    return {
      ...base,
      status: 'warning',
      message: `Late. Last reading ${ago}, expected every ${every}.`,
    }
  }
  return {
    ...base,
    status: 'ok',
    message: `Last reading ${ago}, on schedule (every ${every}).`,
  }
}

export function checkBattery(
  row: Pick<SensorHealthRow, 'batteryPercent'>
): CheckResult {
  const base = { key: 'battery' as const, label: 'Battery' }
  const pct = row.batteryPercent
  if (pct === null) {
    return {
      ...base,
      status: 'unknown',
      message: "This sensor doesn't report its battery.",
    }
  }
  if (pct < BATTERY_CRITICAL_PERCENT) {
    return {
      ...base,
      status: 'critical',
      message: `Battery critically low (${pct}%).`,
    }
  }
  if (pct < BATTERY_WARN_PERCENT) {
    return { ...base, status: 'warning', message: `Battery low (${pct}%).` }
  }
  return { ...base, status: 'ok', message: `${pct}%.` }
}

export function checkData(
  row: Pick<SensorHealthRow, 'dataStatus' | 'dataMessage'>
): CheckResult {
  const base = { key: 'data' as const, label: 'Data looks right' }
  if (row.dataStatus === null) {
    return {
      ...base,
      status: 'unknown',
      message: row.dataMessage ?? 'No recent readings to judge.',
    }
  }
  return {
    ...base,
    status: row.dataStatus,
    message:
      row.dataMessage ??
      (row.dataStatus === 'ok'
        ? 'Recent readings in range, no jumps or vendor flags.'
        : 'Recent readings look wrong.'),
  }
}

export function runChecks(row: SensorHealthRow, now: Date): CheckResult[] {
  return [checkReporting(row, now), checkBattery(row), checkData(row)]
}

export function worstStatus(statuses: HealthStatus[]): HealthStatus {
  const known = statuses.filter((s) => s !== 'unknown')
  if (known.length === 0) return 'unknown'
  return known.reduce((worst, s) =>
    STATUS_RANK[s] < STATUS_RANK[worst] ? s : worst
  )
}

export interface EvaluatedRow extends SensorHealthRow {
  checks: CheckResult[]
  status: HealthStatus
  /** One line: the worst failing check's message, or empty when all pass. */
  summary: string
}

export function evaluate(row: SensorHealthRow, now: Date): EvaluatedRow {
  const checks = runChecks(row, now)
  const status = worstStatus(checks.map((c) => c.status))
  const failing = checks
    .filter((c) => c.status === 'critical' || c.status === 'warning')
    .sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status])
  return { ...row, checks, status, summary: failing[0]?.message ?? '' }
}

/** Problems first, then longest since last data. */
export function compareRows(a: EvaluatedRow, b: EvaluatedRow): number {
  const byStatus = STATUS_RANK[a.status] - STATUS_RANK[b.status]
  if (byStatus !== 0) return byStatus
  const at = a.lastDataAt ? new Date(a.lastDataAt).getTime() : 0
  const bt = b.lastDataAt ? new Date(b.lastDataAt).getTime() : 0
  return at - bt
}

export const STATUS_LABEL: Record<HealthStatus, string> = {
  critical: 'Needs attention',
  warning: 'Check soon',
  ok: 'OK',
  unknown: 'Unknown',
}
