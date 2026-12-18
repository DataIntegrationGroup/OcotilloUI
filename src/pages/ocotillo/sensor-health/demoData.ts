import type {
  HealthStatus,
  SensorHealthCheck,
  SensorHealthReport,
  SensorHealthRow,
} from './sensorHealth'

/**
 * Bundled sample report, shaped exactly like GET /sensor-health, for when the
 * API can't answer. Every well, serial and reading here is made up, and the
 * check results are written out by hand rather than computed: the rules live
 * in the API. Times are relative to `now` so the sample always looks current.
 */

const HOUR_MS = 60 * 60_000
const DAY_MS = 24 * HOUR_MS

const ago = (now: Date, hours: number) =>
  new Date(now.getTime() - hours * HOUR_MS).toISOString()

const check = (
  key: SensorHealthCheck['key'],
  status: HealthStatus,
  message: string
): SensorHealthCheck => ({
  key,
  label: {
    reporting: 'Reporting',
    battery: 'Battery',
    data: 'Data looks right',
  }[key],
  status,
  message,
})

function days(
  now: Date,
  perDay: number,
  overrides: Record<number, number> = {}
) {
  return Array.from({ length: 14 }, (_, i) => {
    const daysAgo = 13 - i
    return {
      date: new Date(now.getTime() - daysAgo * DAY_MS)
        .toISOString()
        .slice(0, 10),
      received: overrides[daysAgo] ?? perDay,
    }
  })
}

type Sample = Pick<
  SensorHealthRow,
  'point_id' | 'serial_no' | 'battery_percent' | 'status' | 'summary' | 'checks'
> &
  Partial<SensorHealthRow> & { hoursAgo: number; diver: boolean }

function row(now: Date, s: Sample): SensorHealthRow {
  const { hoursAgo, diver, ...rest } = s
  return {
    source_id: diver ? 'sample-diver' : 'sample-wellntel',
    sensor_type: diver ? 'Pressure Transducer' : 'Acoustic Sounder',
    thing_id: null,
    installed_on: null,
    battery_voltage: null,
    reporting_interval_minutes: diver ? 60 : 240,
    last_data_at: ago(now, hoursAgo),
    daily_counts: days(now, diver ? 24 : 6),
    next_step: null,
    vendor_name: diver ? 'DiverHub' : 'Wellntel',
    vendor_url: null,
    vendor_extras: diver
      ? [{ label: 'Logger memory used', value: '41%' }]
      : [{ label: 'Reading confidence', value: '90%' }],
    ...rest,
  }
}

const ok = (key: SensorHealthCheck['key'], message: string) =>
  check(key, 'ok', message)

export function demoSensorHealthReport(now: Date): SensorHealthReport {
  const sensors: SensorHealthRow[] = [
    row(now, {
      diver: false,
      hoursAgo: 98,
      point_id: 'XX-0101',
      serial_no: 'WN-0001',
      battery_percent: null,
      battery_voltage: 3.6,
      status: 'critical',
      summary: 'Not reporting. Last reading 4 days ago, expected every 4 h.',
      checks: [
        check(
          'reporting',
          'critical',
          'Not reporting. Last reading 4 days ago, expected every 4 h.'
        ),
        check(
          'battery',
          'unknown',
          '3.6 V. No low-battery threshold is set for this sensor.'
        ),
        ok('data', 'Last 6 readings steady, no negative values.'),
      ],
      daily_counts: days(now, 6, { 4: 3, 3: 0, 2: 0, 1: 0, 0: 0 }),
      next_step:
        'It stopped with the battery at 3.6 V, which usually means the gateway lost power or cell signal. Check the gateway on the next site visit.',
    }),
    row(now, {
      diver: true,
      hoursAgo: 0.6,
      point_id: 'XX-0102',
      serial_no: 'DV-0002',
      battery_percent: null,
      status: 'critical',
      summary: 'Readings look wrong. 4 of the last 6 are negative.',
      checks: [
        ok('reporting', 'Last reading 36 min ago, on schedule (every 1 h).'),
        check('battery', 'unknown', "Diver-HUB doesn't report battery."),
        check(
          'data',
          'critical',
          'Readings look wrong. 4 of the last 6 are negative.'
        ),
      ],
      next_step:
        'Negative depth usually means the cable length or reference changed. Check the Diver-HUB settings for this point.',
    }),
    row(now, {
      diver: true,
      hoursAgo: 0.4,
      point_id: 'XX-0103',
      serial_no: 'DV-0003',
      battery_percent: null,
      status: 'warning',
      summary: 'Readings look jumpy. Changed 38.0 ft between two readings.',
      checks: [
        ok('reporting', 'Last reading 24 min ago, on schedule (every 1 h).'),
        check('battery', 'unknown', "Diver-HUB doesn't report battery."),
        check(
          'data',
          'warning',
          'Readings look jumpy. Changed 38.0 ft between two readings.'
        ),
      ],
    }),
    row(now, {
      diver: false,
      hoursAgo: 14,
      point_id: 'XX-0104',
      serial_no: 'WN-0004',
      battery_percent: null,
      battery_voltage: 3.5,
      status: 'warning',
      summary: 'Late. Last reading 14 h ago, expected every 4 h.',
      checks: [
        check(
          'reporting',
          'warning',
          'Late. Last reading 14 h ago, expected every 4 h.'
        ),
        check(
          'battery',
          'unknown',
          '3.5 V. No low-battery threshold is set for this sensor.'
        ),
        ok('data', 'Last 6 readings steady, no negative values.'),
      ],
      daily_counts: days(now, 6, { 0: 1 }),
    }),
    row(now, {
      diver: true,
      hoursAgo: 3,
      point_id: 'XX-0105',
      serial_no: 'DV-0005',
      battery_percent: null,
      status: 'warning',
      summary: 'Late. Last reading 3 h ago, expected every 1 h.',
      checks: [
        check(
          'reporting',
          'warning',
          'Late. Last reading 3 h ago, expected every 1 h.'
        ),
        check('battery', 'unknown', "Diver-HUB doesn't report battery."),
        ok('data', 'Last 6 readings steady, no negative values.'),
      ],
    }),
    row(now, {
      diver: true,
      hoursAgo: 0.3,
      point_id: 'XX-0108',
      serial_no: 'DV-0008',
      battery_percent: null,
      status: 'ok',
      summary: '',
      checks: [
        ok('reporting', 'Last reading 18 min ago, on schedule (every 1 h).'),
        check('battery', 'unknown', "Diver-HUB doesn't report battery."),
        ok('data', 'Last 6 readings steady, no negative values.'),
      ],
    }),
    row(now, {
      diver: false,
      hoursAgo: 2,
      point_id: 'XX-0109',
      serial_no: 'WN-0009',
      battery_percent: null,
      battery_voltage: 3.6,
      status: 'ok',
      summary: '',
      checks: [
        ok('reporting', 'Last reading 2 h ago, on schedule (every 4 h).'),
        check(
          'battery',
          'unknown',
          '3.6 V. No low-battery threshold is set for this sensor.'
        ),
        ok('data', 'Last 6 readings steady, no negative values.'),
      ],
    }),
  ]

  return {
    generated_at: now.toISOString(),
    sources: [
      {
        id: 'sample-diver',
        label: 'Van Essen Diver (sample)',
        status: 'ok',
        message: null,
        sensor_count: 4,
      },
      {
        id: 'sample-wellntel',
        label: 'Wellntel (sample)',
        status: 'ok',
        message: null,
        sensor_count: 3,
      },
    ],
    sensors,
  }
}
