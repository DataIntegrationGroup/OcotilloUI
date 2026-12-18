import {
  fetchWellntelReadings,
  WELLNTEL_POINT_ID_MAP,
  type WellntelReading,
} from '@/providers/wellntel-data-provider'
import { type SensorHealthRow, summarizeSeries } from '../sensorHealth'

/**
 * Wellntel adapter: turns the analytics API's readings into health rows.
 * Everything health-specific is done by `summarizeSeries`; this file only
 * groups readings by well and fills in what Wellntel can tell us. The API
 * reports no battery, so that check reads "unknown".
 */

export const WELLNTEL_SENSOR_TYPE = 'Wellntel acoustic'
const LOOKBACK_DAYS = 14
const DAY_MS = 24 * 60 * 60_000

export function wellntelRowsFromReadings(
  readings: WellntelReading[],
  now: Date
): SensorHealthRow[] {
  // Seed the wells we know about, so one that has gone silent for the whole
  // window still gets a row instead of vanishing. Until deployments come from
  // Ocotillo, the client's well-name map is the only list we have.
  const byWell = new Map<string, WellntelReading[]>(
    Object.keys(WELLNTEL_POINT_ID_MAP).map((name) => [name, []])
  )
  for (const r of readings) {
    const list = byWell.get(r.wellName) ?? []
    list.push(r)
    byWell.set(r.wellName, list)
  }

  return [...byWell.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([wellName, wellReadings], index) => {
      const summary = summarizeSeries(
        wellReadings.map((r) => ({ time: r.timestamp, value: r.depth })),
        now,
        { days: LOOKBACK_DAYS, fallbackIntervalMinutes: 4 * 60, unit: 'ft' }
      )
      const latest = wellReadings.length
        ? wellReadings.reduce((a, b) => (b.timestamp > a.timestamp ? b : a))
        : null
      return {
        source: 'live' as const,
        deploymentId: -(index + 1),
        thingId: null,
        pointId: latest?.pointId ?? WELLNTEL_POINT_ID_MAP[wellName] ?? wellName,
        sensorType: WELLNTEL_SENSOR_TYPE,
        serialNo: wellName,
        installedOn: null,
        batteryPercent: null,
        nextStep: null,
        vendorName: 'Wellntel',
        vendorUrl: null,
        vendorExtras: [
          { label: 'Wellntel well name', value: wellName },
          {
            label: 'Latest depth to water',
            value: latest ? `${latest.depth} ft` : '—',
          },
          {
            label: 'Latest temperature',
            value:
              latest?.temperatureC == null
                ? '—'
                : `${latest.temperatureC.toFixed(1)} °C`,
          },
          {
            label: 'Readings in last 14 days',
            value: String(wellReadings.length),
          },
        ],
        ...summary,
      }
    })
}

export async function fetchWellntelHealthRows(
  now: Date
): Promise<SensorHealthRow[]> {
  const readings = await fetchWellntelReadings({
    start: new Date(now.getTime() - LOOKBACK_DAYS * DAY_MS),
    end: now,
  })
  return wellntelRowsFromReadings(readings, now)
}
