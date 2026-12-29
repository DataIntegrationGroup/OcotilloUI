import { describe, expect, it } from 'vitest'
import {
  formatWellChipLabel,
  formatWellChipSummary,
  markBundleFailures,
  summarizeWellChips,
} from '@/utils/WellBatchExport'
import type { WellChipState } from '@/interfaces/ocotillo/IWellBatchExport'

describe('batch chip failure classification', () => {
  const resolvedAndNotFound: WellChipState[] = [
    { query: 'WELL-0004', status: 'resolved', wellId: 4 },
    { query: 'WELL-0005', status: 'resolved', wellId: 5 },
    { query: 'NOT-A-WELL', status: 'error' },
  ]

  it('classifies a resolved well with a failed bundle separately from an unresolved name', () => {
    const chips = markBundleFailures(resolvedAndNotFound, [5])

    expect(chips.map((chip) => chip.status)).toEqual([
      'resolved',
      'load_failed',
      'error',
    ])
    expect(chips[0]).toBe(resolvedAndNotFound[0])
    expect(chips[1]).toEqual({ query: 'WELL-0005', status: 'load_failed' })
    expect(chips[2]).toBe(resolvedAndNotFound[2])
  })

  it('formats distinct labels for resolved, load-failed, and not-found chips', () => {
    const chips = markBundleFailures(resolvedAndNotFound, [5])

    expect(formatWellChipLabel(chips[0], 'WELL-0004')).toBe('WELL-0004')
    expect(formatWellChipLabel(chips[1])).toBe('WELL-0005 · load failed')
    expect(formatWellChipLabel(chips[2])).toBe('NOT-A-WELL · not found')
  })

  it('counts load failures separately from unresolved names', () => {
    const chips = markBundleFailures(resolvedAndNotFound, [5])
    const summary = summarizeWellChips(chips)

    expect(summary).toEqual({
      resolvedCount: 1,
      notFoundCount: 1,
      loadFailedCount: 1,
    })
    expect(formatWellChipSummary(summary)).toBe(
      '1 resolved and 1 unresolved and 1 failed to load'
    )
  })

  it('reports zero resolved wells when every bundle fails', () => {
    const chips = markBundleFailures(
      resolvedAndNotFound.slice(0, 2),
      [4, 5]
    )
    const summary = summarizeWellChips(chips)

    expect(summary).toEqual({
      resolvedCount: 0,
      notFoundCount: 0,
      loadFailedCount: 2,
    })
    expect(formatWellChipSummary(summary)).toBe(
      '0 resolved and 2 failed to load'
    )
  })
})
