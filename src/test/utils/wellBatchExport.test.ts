import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildBatchFilename,
  buildSnapshotFromBundle,
  expandPasteLines,
  parseIds,
  safeFilenamePrefix,
  selectBundleResults,
} from '@/utils/WellBatchExport'
import { buildFieldSheetHtmlDocuments } from '@/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument'
import { buildWellFieldSheetHtmlArgs } from '@/hooks/useWellCompilationData'
import type { IWell } from '@/interfaces/ocotillo'
import type { WellBundle } from '@/interfaces/ocotillo/IWellBatchExport'

describe('selectBundleResults', () => {
  it('excludes rejected ids and keeps resolved order for fulfilled ones', () => {
    const results = [
      { status: 'fulfilled' as const, id: 1, value: { well: { id: 1 } } },
      { status: 'rejected' as const, id: 2, reason: new Error('boom') },
      { status: 'fulfilled' as const, id: 3, value: { well: { id: 3 } } },
    ]

    const { loadedByWellId, failedIds, skippedIds } =
      selectBundleResults(results)

    expect(failedIds).toEqual([2])
    expect(skippedIds).toEqual([2])
    expect([...loadedByWellId.keys()]).toEqual([1, 3])
  })

  it('returns zero loaded bundles when every well fails', () => {
    const results = [
      { status: 'rejected' as const, id: 1, reason: new Error('a') },
      { status: 'rejected' as const, id: 2, reason: new Error('b') },
    ]

    const { loadedByWellId, failedIds, skippedIds } =
      selectBundleResults(results)

    expect(loadedByWellId.size).toBe(0)
    expect(failedIds).toEqual([1, 2])
    expect(skippedIds).toEqual([1, 2])
  })
})

describe('parseIds', () => {
  it('keeps full well names with spaces and parentheses', () => {
    expect(parseIds('FCN-1636 Parity Test Well (STG)')).toEqual([
      'FCN-1636 Parity Test Well (STG)',
    ])
  })

  it('drops blank lines', () => {
    expect(parseIds('SM-0028\n\n   \nWL-0531')).toEqual(['SM-0028', 'WL-0531'])
  })
})

describe('expandPasteLines', () => {
  const wellsByName = new Map<string, IWell>([
    ['FCN-1636 PARITY TEST WELL (STG)', { id: 11, name: 'FCN-1636 Parity Test Well (STG)' } as IWell],
    ['SM-0028', { id: 920, name: 'SM-0028' } as IWell],
    ['WL-0531', { id: 11395, name: 'WL-0531' } as IWell],
  ])
  const resolveToken = async (token: string) =>
    wellsByName.get(
      token
        .normalize('NFKC')
        .trim()
        .replace(/\s+/g, ' ')
        .toUpperCase()
    )

  it('resolves a full-line name containing spaces', async () => {
    const candidates = await expandPasteLines(['FCN-1636 Parity Test Well (STG)'], resolveToken)
    expect(candidates).toEqual([
      { token: 'FCN-1636 Parity Test Well (STG)', match: wellsByName.get('FCN-1636 PARITY TEST WELL (STG)') },
    ])
  })

  it('falls back to the leading token for names with trailing text', async () => {
    const candidates = await expandPasteLines(['SM-0028 — comment'], resolveToken)
    expect(candidates).toEqual([{ token: 'SM-0028', match: wellsByName.get('SM-0028') }])
  })

  it('splits comma-separated names into separate candidates', async () => {
    const candidates = await expandPasteLines(['SM-0028, WL-0531'], resolveToken)
    expect(candidates).toEqual([
      { token: 'SM-0028', match: wellsByName.get('SM-0028') },
      { token: 'WL-0531', match: wellsByName.get('WL-0531') },
    ])
  })

  it('keeps an unresolvable candidate as an error entry', async () => {
    const candidates = await expandPasteLines(['Not A Well'], resolveToken)
    expect(candidates).toEqual([{ token: 'Not A Well', match: undefined }])
  })
})

describe('buildBatchFilename', () => {
  it('uses local date parts, zero-padded', () => {
    expect(buildBatchFilename(new Date(2026, 11, 28, 19, 0))).toBe(
      'FieldSheets_Batch_2026-12-28'
    )
  })

  it('defaults to today', () => {
    expect(buildBatchFilename()).toMatch(/^FieldSheets_Batch_\d{4}-\d{2}-\d{2}$/)
  })
})

describe('safeFilenamePrefix', () => {
  it('falls back to the dated batch filename for an empty prefix', () => {
    expect(safeFilenamePrefix('')).toMatch(/^FieldSheets_Batch_\d{4}-\d{2}-\d{2}$/)
    expect(safeFilenamePrefix('   ')).toMatch(/^FieldSheets_Batch_\d{4}-\d{2}-\d{2}$/)
  })

  it('keeps a sanitized non-empty prefix', () => {
    expect(safeFilenamePrefix('Client Run!')).toBe('Client_Run')
  })
})

describe('buildBatchFilename date boundaries', () => {
  const originalTz = process.env.TZ

  afterEach(() => {
    if (originalTz === undefined) delete process.env.TZ
    else process.env.TZ = originalTz
  })

  it('uses the local calendar date when UTC and local dates differ', () => {
    process.env.TZ = 'America/Denver'
    const utcEarlyMorning = new Date('2026-12-30T05:00:00Z')
    expect(buildBatchFilename(utcEarlyMorning)).toBe('FieldSheets_Batch_2026-12-29')

    process.env.TZ = 'UTC'
    expect(buildBatchFilename(new Date('2026-12-30T05:00:00Z'))).toBe(
      'FieldSheets_Batch_2026-12-30'
    )
  })
})

describe('batch page composition', () => {
  const bundle = (): WellBundle => ({
    well: { id: 42, name: 'AB-0001' } as never,
    contacts: [],
    assets: [],
    observations: [],
    sensorDeployments: [],
    sampleMethodsBySampleId: {},
    sampleContactsBySampleId: {},
    chartSeries: [],
  })

  const pageCount = (html: string) =>
    (html.match(/class="sheet-page"/g) ?? []).length

  it('renders one page per well with the owner page off', () => {
    const snapshot = buildSnapshotFromBundle(bundle())
    const html = buildFieldSheetHtmlDocuments([
      buildWellFieldSheetHtmlArgs(snapshot, { includeOwnerPage: false }),
    ])

    expect(pageCount(html)).toBe(1)
  })

  it('renders two pages per well with the owner page on', () => {
    const snapshot = buildSnapshotFromBundle(bundle())
    const html = buildFieldSheetHtmlDocuments([
      buildWellFieldSheetHtmlArgs(snapshot, { includeOwnerPage: true }),
    ])

    expect(pageCount(html)).toBe(2)
  })
})

describe('buildSnapshotFromBundle', () => {
  it('carries chart series, year span, QR data URL and field staff contact', () => {
    const bundle: WellBundle = {
      well: { id: 42, name: 'AB-0001' } as never,
      contacts: [],
      assets: [],
      observations: [],
      sensorDeployments: [],
      sampleMethodsBySampleId: {},
      sampleContactsBySampleId: {},
      chartSeries: [
        {
          id: 42,
          name: 'AB-0001',
          style: 'scatter',
          data: [
            { phenomenonTime: new Date('2026-01-01T00:00:00Z'), result: 5 },
          ],
        },
      ],
      yearSpan: '2026–2027',
      qrDataUrl: 'data:image/png;base64,QR',
      fieldStaffContact: {
        id: 1,
        name: 'Field Staff',
        role: 'Field Staff',
        release_status: 'public',
        created_at: new Date('2026-01-01T00:00:00Z'),
      },
    }

    const snapshot = buildSnapshotFromBundle(bundle)

    expect(snapshot.chartSeries).toEqual(bundle.chartSeries)
    expect(snapshot.yearSpan).toBe('2026–2027')
    expect(snapshot.qrDataUrl).toBe('data:image/png;base64,QR')
    expect(snapshot.fieldStaffContact?.name).toBe('Field Staff')
  })
})
