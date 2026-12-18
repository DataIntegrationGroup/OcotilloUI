import type { DailyCount, SensorHealthRow } from './sensorHealth'

/**
 * Sample rows for the WIP sensor health page. No API endpoint exists yet, so
 * every well, serial and reading here is made up. Times are relative to `now`
 * so a preview always looks current.
 */

const HOUR = 60
const DAY_MS = 24 * 60 * 60_000

const hoursAgo = (now: Date, h: number) =>
  new Date(now.getTime() - h * 60 * 60_000).toISOString()

/** `perDay` expected; `overrides` maps days-ago (0 = today) to a count. */
function dailyCounts(
  now: Date,
  perDay: number,
  overrides: Record<number, number> = {}
): DailyCount[] {
  return Array.from({ length: 14 }, (_, i) => {
    const daysAgo = 13 - i
    const date = new Date(now.getTime() - daysAgo * DAY_MS)
      .toISOString()
      .slice(0, 10)
    return { date, received: overrides[daysAgo] ?? perDay }
  })
}

const DIVER = 'Van Essen Diver'
const WELLNTEL = 'Wellntel acoustic'

const diverExtras = (memory: number, temp: string) => [
  { label: 'Logger memory used', value: `${memory}%` },
  { label: 'Water temperature', value: temp },
]

const wellntelExtras = (signal: number, confidence: number, seen: string) => [
  { label: 'Gateway signal', value: `${signal}%` },
  { label: 'Reading confidence', value: `${confidence}%` },
  { label: 'Gateway last seen', value: seen },
]

export function demoSensorHealthRows(now: Date): SensorHealthRow[] {
  const diver = {
    source: 'sample' as const,
    sensorType: DIVER,
    reportingIntervalMinutes: HOUR,
    vendorName: 'DiverHub',
    vendorUrl: null,
    nextStep: null,
  }
  const wellntel = {
    source: 'sample' as const,
    sensorType: WELLNTEL,
    reportingIntervalMinutes: 4 * HOUR,
    vendorName: 'Wellntel',
    vendorUrl: null,
    nextStep: null,
  }
  const ok = { dataStatus: 'ok' as const, dataMessage: null }

  return [
    {
      ...wellntel,
      deploymentId: 1,
      thingId: null,
      pointId: 'XX-0101',
      serialNo: 'WN-0001',
      installedOn: '2025-04-02',
      lastDataAt: hoursAgo(now, 98),
      batteryPercent: 62,
      ...ok,
      dataMessage: 'The readings it did send were in range.',
      nextStep:
        'It stopped with a healthy battery, which usually means the gateway lost power or cell signal. Check the gateway on the next site visit.',
      vendorExtras: wellntelExtras(41, 88, `${Math.round(98 / 24)} days ago`),
      dailyCounts: dailyCounts(now, 6, { 4: 3, 3: 0, 2: 0, 1: 0, 0: 0 }),
    },
    {
      ...diver,
      deploymentId: 2,
      thingId: null,
      pointId: 'XX-0102',
      serialNo: 'DV-0002',
      installedOn: '2023-09-18',
      lastDataAt: hoursAgo(now, 0.6),
      batteryPercent: 8,
      ...ok,
      nextStep: 'Bring a replacement Diver on the next visit.',
      vendorExtras: diverExtras(64, '17.2 °C'),
      dailyCounts: dailyCounts(now, 24),
    },
    {
      ...diver,
      deploymentId: 3,
      thingId: null,
      pointId: 'XX-0103',
      serialNo: 'DV-0003',
      installedOn: '2024-02-07',
      lastDataAt: hoursAgo(now, 0.4),
      batteryPercent: 71,
      dataStatus: 'critical',
      dataMessage: 'Readings look wrong. Level jumped 38 ft in 1 h.',
      vendorExtras: diverExtras(22, '16.8 °C'),
      dailyCounts: dailyCounts(now, 24),
    },
    {
      ...wellntel,
      deploymentId: 4,
      thingId: null,
      pointId: 'XX-0104',
      serialNo: 'WN-0004',
      installedOn: '2025-06-11',
      lastDataAt: hoursAgo(now, 14),
      batteryPercent: 55,
      ...ok,
      vendorExtras: wellntelExtras(28, 91, '13 h ago'),
      dailyCounts: dailyCounts(now, 6, { 0: 1 }),
    },
    {
      ...diver,
      deploymentId: 5,
      thingId: null,
      pointId: 'XX-0105',
      serialNo: 'DV-0005',
      installedOn: '2022-11-30',
      lastDataAt: hoursAgo(now, 0.5),
      batteryPercent: 22,
      ...ok,
      vendorExtras: diverExtras(48, '18.1 °C'),
      dailyCounts: dailyCounts(now, 24),
    },
    {
      ...wellntel,
      deploymentId: 6,
      thingId: null,
      pointId: 'XX-0106',
      serialNo: 'WN-0006',
      installedOn: '2025-03-14',
      lastDataAt: hoursAgo(now, 3),
      batteryPercent: 81,
      dataStatus: 'warning',
      dataMessage: '3 of the last 6 readings were rejected.',
      vendorExtras: wellntelExtras(77, 54, '3 h ago'),
      dailyCounts: dailyCounts(now, 6),
    },
    {
      ...diver,
      deploymentId: 7,
      thingId: null,
      pointId: 'XX-0107',
      serialNo: 'DV-0007',
      installedOn: '2024-07-22',
      lastDataAt: hoursAgo(now, 0.7),
      batteryPercent: 64,
      dataStatus: 'warning',
      dataMessage: '9 hourly readings missing in the last day.',
      vendorExtras: diverExtras(51, '16.4 °C'),
      dailyCounts: dailyCounts(now, 24, { 1: 15 }),
    },
    {
      ...diver,
      deploymentId: 8,
      thingId: null,
      pointId: 'XX-0108',
      serialNo: 'DV-0008',
      installedOn: '2023-05-03',
      lastDataAt: hoursAgo(now, 0.3),
      batteryPercent: 88,
      ...ok,
      vendorExtras: diverExtras(12, '17.9 °C'),
      dailyCounts: dailyCounts(now, 24),
    },
    {
      ...wellntel,
      deploymentId: 9,
      thingId: null,
      pointId: 'XX-0109',
      serialNo: 'WN-0009',
      installedOn: '2025-08-01',
      lastDataAt: hoursAgo(now, 2),
      batteryPercent: 74,
      ...ok,
      vendorExtras: wellntelExtras(66, 93, '1 h ago'),
      dailyCounts: dailyCounts(now, 6),
    },
    {
      ...diver,
      deploymentId: 10,
      thingId: null,
      pointId: 'XX-0110',
      serialNo: 'DV-0010',
      installedOn: '2021-10-15',
      lastDataAt: hoursAgo(now, 0.8),
      batteryPercent: 93,
      ...ok,
      vendorExtras: diverExtras(30, '15.6 °C'),
      dailyCounts: dailyCounts(now, 24),
    },
    {
      ...wellntel,
      deploymentId: 11,
      thingId: null,
      pointId: 'XX-0111',
      serialNo: 'WN-0011',
      installedOn: '2025-05-20',
      lastDataAt: hoursAgo(now, 1),
      batteryPercent: 67,
      ...ok,
      vendorExtras: wellntelExtras(70, 90, '1 h ago'),
      dailyCounts: dailyCounts(now, 6),
    },
  ]
}
