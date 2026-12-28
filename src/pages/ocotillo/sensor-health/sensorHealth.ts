/**
 * Sensor health (WIP). OcotilloAPI's GET /sensor-health does all the work:
 * it asks every vendor source, runs the same checks on every sensor and sorts
 * problems first. The UI only renders the report, so nothing here knows which
 * vendor a sensor came from or how health is judged.
 */

import { axiosInstance } from '@/providers/ocotillo-data-provider'
import { settings } from '@/settings'
import { demoSensorHealthReport } from './demoData'

export const SHOW_SENSOR_HEALTH =
  import.meta.env.DEV === true || import.meta.env.VITE_APP_ENV === 'preview'

export type HealthStatus = 'ok' | 'warning' | 'critical' | 'unknown'

export interface SensorHealthCheck {
  key: 'reporting' | 'battery' | 'data'
  label: string
  status: HealthStatus
  message: string
}

export interface SensorHealthRow {
  source_id: string
  sensor_type: string
  serial_no: string
  point_id: string | null
  thing_id: number | null
  installed_on: string | null
  reporting_interval_minutes: number
  last_data_at: string | null
  battery_percent: number | null
  /** Volts, for sensors that report voltage instead of charge. */
  battery_voltage: number | null
  status: HealthStatus
  summary: string
  checks: SensorHealthCheck[]
  daily_counts: { date: string; received: number }[]
  next_step: string | null
  vendor_name: string
  vendor_url: string | null
  vendor_extras: { label: string; value: string }[]
}

export interface SensorHealthSource {
  id: string
  label: string
  status: 'ok' | 'not_configured' | 'error'
  message: string | null
  sensor_count: number
}

export interface SensorHealthReport {
  generated_at: string
  sources: SensorHealthSource[]
  sensors: SensorHealthRow[]
}

export interface LoadedReport {
  report: SensorHealthReport
  /** True when the API couldn't answer and this is bundled sample data. */
  isSample: boolean
  /** Why the sample is showing, when it is. */
  reason: string | null
}

const reasonFor = (error: unknown) => {
  const status = (error as { response?: { status?: number } })?.response?.status
  if (status === 404)
    return "This Ocotillo API doesn't have /sensor-health yet."
  if (status === 401 || status === 403)
    return "You don't have access to sensor health on this API."
  return "Couldn't reach the Ocotillo API."
}

/**
 * The live report, or bundled sample data when the API can't answer, which
 * is the case on a preview that talks to an API without this endpoint.
 */
export async function loadSensorHealth(): Promise<LoadedReport> {
  try {
    const { data } = await axiosInstance.get<SensorHealthReport>(
      `${settings.ocotillo_api_url.replace(/\/$/, '')}/sensor-health`
    )
    const live = data.sources.some((s) => s.status === 'ok')
    if (live) return { report: data, isSample: false, reason: null }
    return {
      report: demoSensorHealthReport(new Date()),
      isSample: true,
      reason: `The Ocotillo API answered, but no sensor source is working: ${data.sources
        .map(
          (s) =>
            `${s.label} ${s.status.replace('_', ' ')}${s.message ? ` (${s.message})` : ''}`
        )
        .join('; ')}.`,
    }
  } catch (error) {
    return {
      report: demoSensorHealthReport(new Date()),
      isSample: true,
      reason: reasonFor(error),
    }
  }
}

export const STATUS_LABEL: Record<HealthStatus, string> = {
  critical: 'Needs attention',
  warning: 'Check soon',
  ok: 'OK',
  unknown: 'Unknown',
}

export function formatElapsed(fromIso: string, now: Date): string {
  const minutes = Math.max(
    0,
    Math.round((now.getTime() - new Date(fromIso).getTime()) / 60_000)
  )
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} h ago`
  return `${Math.round(hours / 24)} days ago`
}

export function formatInterval(minutes: number): string {
  if (minutes % (60 * 24) === 0) {
    const days = minutes / (60 * 24)
    return days === 1 ? 'day' : `${days} days`
  }
  if (minutes % 60 === 0) return `${minutes / 60} h`
  return `${minutes} min`
}
