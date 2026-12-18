import { describe, expect, it } from 'vitest'
import { demoSensorHealthRows } from '@/pages/ocotillo/sensor-health/demoData'
import {
  checkBattery,
  checkData,
  checkReporting,
  compareRows,
  evaluate,
  worstStatus,
} from '@/pages/ocotillo/sensor-health/sensorHealth'

const now = new Date('2026-12-17T12:00:00Z')
const hoursAgo = (h: number) =>
  new Date(now.getTime() - h * 3_600_000).toISOString()

describe('checkReporting', () => {
  it('passes within two delivery intervals', () => {
    const r = checkReporting(
      { lastDataAt: hoursAgo(7), reportingIntervalMinutes: 240 },
      now
    )
    expect(r.status).toBe('ok')
  })

  it('warns past two intervals and goes critical past six', () => {
    const late = { reportingIntervalMinutes: 240 }
    expect(
      checkReporting({ ...late, lastDataAt: hoursAgo(9) }, now).status
    ).toBe('warning')
    expect(
      checkReporting({ ...late, lastDataAt: hoursAgo(25) }, now).status
    ).toBe('critical')
  })

  it('scales with the interval, so an hourly sensor is late sooner', () => {
    const r = checkReporting(
      { lastDataAt: hoursAgo(3), reportingIntervalMinutes: 60 },
      now
    )
    expect(r.status).toBe('warning')
  })

  it('is critical when nothing has arrived', () => {
    const r = checkReporting(
      { lastDataAt: null, reportingIntervalMinutes: 60 },
      now
    )
    expect(r.status).toBe('critical')
  })
})

describe('checkBattery', () => {
  it.each([
    [null, 'unknown'],
    [8, 'critical'],
    [22, 'warning'],
    [30, 'ok'],
  ] as const)('%s%% is %s', (pct, status) => {
    expect(checkBattery({ batteryPercent: pct }).status).toBe(status)
  })
})

describe('checkData', () => {
  it('passes the adapter verdict through and is unknown without one', () => {
    expect(
      checkData({ dataStatus: 'warning', dataMessage: 'x' })
    ).toMatchObject({
      status: 'warning',
      message: 'x',
    })
    expect(checkData({ dataStatus: null, dataMessage: null }).status).toBe(
      'unknown'
    )
  })
})

describe('worstStatus', () => {
  it('ignores unknown unless every check is unknown', () => {
    expect(worstStatus(['ok', 'unknown'])).toBe('ok')
    expect(worstStatus(['unknown', 'unknown'])).toBe('unknown')
    expect(worstStatus(['ok', 'warning', 'critical'])).toBe('critical')
  })
})

describe('evaluate and compareRows', () => {
  const rows = demoSensorHealthRows(now)
    .map((r) => evaluate(r, now))
    .sort(compareRows)

  it('sorts problems first', () => {
    const ranks = rows.map((r) =>
      ['critical', 'warning', 'ok', 'unknown'].indexOf(r.status)
    )
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b))
  })

  it('summarises a failing row with its worst check', () => {
    const silent = rows.find((r) => r.serialNo === 'WN-0001')
    expect(silent?.status).toBe('critical')
    expect(silent?.summary).toMatch(/^Not reporting/)
  })

  it('leaves the summary empty when every check passes', () => {
    expect(rows.filter((r) => r.status === 'ok').every((r) => !r.summary)).toBe(
      true
    )
  })
})

describe('sensor health access', () => {
  it('lets every AMP tier see the page and nobody else', async () => {
    const { canAccessResource } = await import('@/utils/accessControl')
    const can = (groups: string[]) =>
      canAccessResource({
        groups,
        resource: 'ocotillo.sensor-health',
        action: 'list',
      })
    expect(can(['AMP.Viewer'])).toBe(true)
    expect(can(['AMP.Admin'])).toBe(true)
    expect(can([])).toBe(false)
  })
})

describe('summarizeSeries', () => {
  const series = (values: number[], everyHours = 4) =>
    values.map((value, i) => ({
      time: new Date(
        now.getTime() - (values.length - 1 - i) * everyHours * 3_600_000
      ),
      value,
    }))

  it('infers the interval from the gaps and counts readings per day', async () => {
    const { summarizeSeries } = await import(
      '@/pages/ocotillo/sensor-health/sensorHealth'
    )
    const s = summarizeSeries(series([40, 40.1, 40.2, 40.1, 40]), now)
    expect(s.reportingIntervalMinutes).toBe(240)
    expect(s.lastDataAt).toBe(now.toISOString())
    expect(s.dailyCounts).toHaveLength(14)
    expect(s.dailyCounts.reduce((n, d) => n + d.received, 0)).toBe(5)
    expect(s.dataStatus).toBe('ok')
  })

  it('flags a jump and a negative value', async () => {
    const { summarizeSeries } = await import(
      '@/pages/ocotillo/sensor-health/sensorHealth'
    )
    expect(summarizeSeries(series([40, 40, 58]), now).dataStatus).toBe(
      'warning'
    )
    expect(summarizeSeries(series([40, -1, 40]), now).dataStatus).toBe(
      'critical'
    )
  })

  it('has no verdict and no last reading for an empty series', async () => {
    const { summarizeSeries } = await import(
      '@/pages/ocotillo/sensor-health/sensorHealth'
    )
    const s = summarizeSeries([], now, { fallbackIntervalMinutes: 240 })
    expect(s.lastDataAt).toBeNull()
    expect(s.dataStatus).toBeNull()
    expect(s.reportingIntervalMinutes).toBe(240)
  })
})

describe('wellntelRowsFromReadings', () => {
  it('builds one row per well and keeps a silent known well', async () => {
    const { wellntelRowsFromReadings } = await import(
      '@/pages/ocotillo/sensor-health/sources/wellntel'
    )
    const reading = (h: number, depth: number) => ({
      pointId: 'WL-0036',
      wellName: 'Gaume Well',
      timestamp: new Date(now.getTime() - h * 3_600_000),
      timestampRaw: '',
      depth,
      temperatureC: 21.1,
      temperatureRaw: 700,
    })
    const rows = wellntelRowsFromReadings(
      [reading(8, 41.2), reading(4, 41.3), reading(0, 41.25)],
      now
    )
    const gaume = rows.find((r) => r.serialNo === 'Gaume Well')
    expect(gaume).toMatchObject({
      source: 'live',
      pointId: 'WL-0036',
      batteryPercent: null,
      reportingIntervalMinutes: 240,
    })
    expect(evaluate(gaume!, now).status).toBe('ok')

    // Known wells with no readings still get a row, and it fails Reporting.
    const silent = rows.find((r) => r.serialNo === 'Moss Farms Well')
    expect(silent?.lastDataAt).toBeNull()
    expect(evaluate(silent!, now).status).toBe('critical')
  })
})
