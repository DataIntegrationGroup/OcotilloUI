import { describe, expect, it } from 'vitest'
import { buildPdfFilename } from '@/utils/BuildPdfFilename'

describe('buildPdfFilename (single-well / chip download)', () => {
  it('names the file NAME_<local date>_<uuid8>.pdf', () => {
    const name = buildPdfFilename({ id: 7, name: 'wl 0217' } as any, new Date(2026, 11, 2, 9, 0))
    expect(name).toMatch(/^WL_0217_2026-12-02_[0-9a-f]{8}\.pdf$/)
  })

  it('uses the local day, not UTC, late in the evening', () => {
    // 23:30 local on Dec 2 is already Dec 3 in UTC west of Greenwich.
    const name = buildPdfFilename({ id: 7, name: 'WL-0217' } as any, new Date(2026, 11, 2, 23, 30))
    expect(name).toContain('_2026-12-02_')
  })

  it('falls back to the id when the thing has no name', () => {
    expect(buildPdfFilename({ id: 42 } as any, new Date(2026, 0, 5))).toMatch(
      /^42_2026-01-05_[0-9a-f]{8}\.pdf$/
    )
  })
})
