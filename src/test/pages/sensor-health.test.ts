import { beforeEach, describe, expect, it, vi } from 'vitest'

const get = vi.fn()
vi.mock('@/providers/ocotillo-data-provider', () => ({
  axiosInstance: { get: (...args: unknown[]) => get(...args) },
}))
vi.mock('@/settings', () => ({
  settings: { ocotillo_api_url: 'https://api.example/' },
}))

import { demoSensorHealthReport } from '@/pages/ocotillo/sensor-health/demoData'
import {
  formatElapsed,
  formatInterval,
  loadSensorHealth,
  type SensorHealthReport,
} from '@/pages/ocotillo/sensor-health/sensorHealth'

const now = new Date('2026-12-17T12:00:00Z')

const liveReport: SensorHealthReport = {
  generated_at: now.toISOString(),
  sources: [
    {
      id: 'wellntel',
      label: 'Wellntel',
      status: 'ok',
      sensor_count: 0,
      message: null,
    },
  ],
  sensors: [],
}

describe('loadSensorHealth', () => {
  beforeEach(() => {
    get.mockReset()
  })

  it('reads the one /sensor-health endpoint', async () => {
    get.mockResolvedValue({ data: liveReport })
    const loaded = await loadSensorHealth()
    expect(get).toHaveBeenCalledWith('https://api.example/sensor-health')
    expect(loaded).toEqual({
      report: liveReport,
      isSample: false,
      reason: null,
    })
  })

  it('falls back to sample data when the endpoint is missing', async () => {
    get.mockImplementation(async () => {
      throw Object.assign(new Error('nf'), { response: { status: 404 } })
    })
    const loaded = await loadSensorHealth()
    expect(loaded.isSample).toBe(true)
    expect(loaded.reason).toMatch(/sensor-health/)
    expect(loaded.report.sensors.length).toBeGreaterThan(0)
  })

  it('falls back to sample data when no source is configured', async () => {
    get.mockResolvedValue({
      data: {
        ...liveReport,
        sources: [{ ...liveReport.sources[0], status: 'not_configured' }],
      },
    })
    const loaded = await loadSensorHealth()
    expect(loaded.isSample).toBe(true)
    expect(loaded.reason).toMatch(/Wellntel not configured/)
  })
})

describe('demoSensorHealthReport', () => {
  it('covers every status and more than one sensor type', () => {
    const report = demoSensorHealthReport(now)
    const statuses = new Set(report.sensors.map((s) => s.status))
    expect(statuses).toEqual(new Set(['ok', 'warning', 'critical']))
    expect(new Set(report.sensors.map((s) => s.sensor_type)).size).toBe(2)
    for (const sensor of report.sensors) {
      expect(sensor.checks.map((c) => c.key)).toEqual([
        'reporting',
        'battery',
        'data',
      ])
    }
  })
})

describe('formatting', () => {
  it('formats intervals and elapsed time', () => {
    expect(formatInterval(240)).toBe('4 h')
    expect(
      formatElapsed(new Date(now.getTime() - 90 * 60_000).toISOString(), now)
    ).toMatch(/h|min/)
  })
})

describe('sensor health access', () => {
  it('opens to editors and above, the same gate as HydroSync', async () => {
    const { canAccessResource } = await import('@/utils/accessControl')
    const can = (groups: string[]) =>
      canAccessResource({
        groups,
        resource: 'ocotillo.sensor-health',
        action: 'list',
      })
    expect(can(['AMP.Viewer'])).toBe(false)
    expect(can(['AMP.Editor'])).toBe(true)
    expect(can(['AMP.Admin'])).toBe(true)
    expect(can([])).toBe(false)
  })
})
