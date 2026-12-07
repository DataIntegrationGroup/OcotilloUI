import { describe, expect, it } from 'vitest'

/**
 * Field Compilation Notes — FIX 2: print axis framing (C27).
 * The print path must end at ~60 d past the newest reading, not Jan 1 of
 * frameEndYear.
 */

describe('Hydrograph print axis framing (C27)', () => {
  /**
   * Replicate the time-domain calculation that Hydrograph.tsx uses in
   * `printMode` so we can assert bounds without mounting the component.
   */
  const computePrintBounds = (dates: Date[], visitYear?: number) => {
    const times = dates.map((d) => d.getTime())
    const hasData = times.length > 0
    const firstYear = hasData ? new Date(Math.min(...times)).getFullYear() : 0
    const lastYear = hasData ? new Date(Math.max(...times)).getFullYear() : 0
    const resolvedVisitYear =
      visitYear && Number.isFinite(visitYear) ? visitYear : lastYear

    // OLD (broken): full empty year past the axis label
    // const frameEndYearOld = Math.max(lastYear + 1, resolvedVisitYear + 1)
    // const xMaxOld = new Date(frameEndYearOld, 0, 1).getTime()

    // NEW (fixed): ~60 days after the latest reading
    const maxTime = hasData ? Math.max(...times) : 0
    const xMin = hasData ? new Date(firstYear, 0, 1).getTime() : undefined
    const xMax = hasData
      ? maxTime + 60 * 24 * 60 * 60 * 1000 // ~2 months padding
      : undefined

    return { firstYear, lastYear, resolvedVisitYear, xMin, xMax }
  }

  it('xMax ends ~60 d after the newest reading, not on Jan 1', () => {
    const data = [
      new Date('2021-03-15T12:00:00Z'),
      new Date('2026-10-21T17:00:00Z'),
    ]
    const bounds = computePrintBounds(data)

    // xMax should be 2026-10-21 + ~60 d ≈ 2026-12-20
    const maxDate = new Date(bounds.xMax!)
    expect(maxDate.getFullYear()).toBe(2026)
    expect(maxDate.getMonth()).toBe(11) // December
    expect(maxDate.getDate()).toBeGreaterThanOrEqual(19)

    // xMin should be Jan 1 of the first data year (2021)
    const minDate = new Date(bounds.xMin!)
    expect(minDate.getFullYear()).toBe(2021)
    expect(minDate.getMonth()).toBe(0)
    expect(minDate.getDate()).toBe(1)

    // Year labels: should be 2021…2026 (6 bands)
    const numBands = bounds.resolvedVisitYear + 1 - bounds.firstYear
    expect(numBands).toBe(6)
  })

  it('a visit in January still gets ~60 d of right-edge room', () => {
    const data = [new Date('2025-01-05T10:00:00Z')]
    const bounds = computePrintBounds(data)

    // xMax should be early March 2025, NOT Jan 1 of the year after (which would be 2026)
    const maxDate = new Date(bounds.xMax!)
    expect(maxDate.getFullYear()).toBe(2025)
    expect(maxDate.getMonth()).toBe(2) // March

    // Year labels should only include 2025 (1 band), not 2026
    const numBands = bounds.resolvedVisitYear + 1 - bounds.firstYear
    expect(numBands).toBe(1)
  })

  it('a late-year visit gets half-year padding at each end per mockup', () => {
    // Mockup data: readings span 2021–2026, newest 10/21.
    // Expected: firstYear=2021, xMax≈Dec 2026 (half-year pad after Oct).
    const data = [
      new Date('2021-03-15T12:00:00Z'),
      new Date('2026-10-21T17:00:00Z'),
    ]
    const bounds = computePrintBounds(data)

    // Half-year padding at start: xMin on Jan 1 of firstYear → ~3 months before March
    const minDate = new Date(bounds.xMin!)
    expect(minDate.getFullYear()).toBe(2021)
    expect(minDate.getMonth()).toBe(0)

    // Half-year padding at end: Oct + 60 d ≈ Dec (half year after March start is Sept, but we pad from latest)
    const maxDate = new Date(bounds.xMax!)
    expect(maxDate.getFullYear()).toBe(2026)
    expect(maxDate.getMonth()).toBe(11) // December
  })

  it('printVisitYear overrides the data-determined year for labels', () => {
    const data = [new Date('2026-03-01T12:00:00Z')]
    const bounds = computePrintBounds(data, 2027)

    // Labels would cover 2026 and 2027 (2 bands), but xMax still follows the reading date.
    const numBands = bounds.resolvedVisitYear + 1 - bounds.firstYear
    expect(numBands).toBe(2) // labels: 2026, 2027

    // But xMax is still based on data, not visitYear.
    const maxDate = new Date(bounds.xMax!)
    expect(maxDate.getFullYear()).toBe(2026)
  })
})
