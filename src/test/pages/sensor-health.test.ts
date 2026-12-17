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
