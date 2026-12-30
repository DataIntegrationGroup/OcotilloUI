/**
 * BDMS-1635 J1 — owner-page model contract: page-2 fields (readings, yearSpan,
 * fieldStaff, lastRecorded, depthUnit) plus pure yearSpanOf, sanitized staff
 * privacy, and page-1 output stability.
 */
import { describe, expect, it } from 'vitest'
import {
  buildFieldSheetModel,
  READINGS_ROW_LIMIT,
} from '@/components/pdf/fieldCompilation/model/buildFieldSheetModel'
import { yearSpanOf } from '@/components/pdf/fieldCompilation/model/format'

const well = {
  id: 1635,
  name: 'WL-0217',
  alternate_ids: [],
  current_location: { properties: {} },
  site_notes: [],
  notes: [],
} as any

const baseInput = () => ({
  well,
  contacts: [] as any[],
  assets: [] as any[],
  observations: [] as any[],
  sensorDeployments: [] as any[],
  sampleMethodsBySampleId: {} as Record<number, string>,
  includeConfidentialContacts: true,
})

const model = (overrides: Record<string, unknown> = {}) =>
  buildFieldSheetModel({ ...baseInput(), ...overrides }) as ReturnType<typeof buildFieldSheetModel>

const reading = (date: string, extra: Record<string, unknown>) => ({
  observation_datetime: `${date}T17:00:00Z`,
  ...extra,
})

const wl = (date: string, depth: number | null, status = 'Water level not affected') =>
  reading(date, {
    depth_to_water_bgs: depth,
    measuring_point_height: 2.1,
    groundwater_level_reason: status,
    unit: 'ft',
  })

describe('yearSpanOf / yearSpan (full history vs override)', () => {
  it('spans the full ordered history through the chart frame year band', () => {
    const rows = Array.from({ length: 12 }, (_, i) => wl(`${2015 + i}-06-15`, 10 + i))
    const m = model({
      observations: rows,
      printedAt: new Date('2026-12-09T12:00:00Z'),
    })
    expect(m.readings).toHaveLength(READINGS_ROW_LIMIT)
    expect(m.yearSpan).toBe('2015\u20132027')
    expect(yearSpanOf(rows, 2026)).toBe('2015\u20132027')
  })

  it('lets a supplied yearSpan override the computed span', () => {
    const m = model({ observations: [wl('2024-01-10', 39.5)], yearSpan: '2020\u20132024' })
    expect(m.yearSpan).toBe('2020\u20132024')
  })

  it('returns an empty span for no observations; single year prints one range', () => {
    expect(model().yearSpan).toBe('')
    expect(yearSpanOf([])).toBe('')
    expect(yearSpanOf([reading('2024-01-10', {})], 2024)).toBe('2024\u20132025')
    expect(yearSpanOf([reading('2024-01-10', {})], 2026)).toBe('2024\u20132026')
  })

  it('drops chemistry-only and undated rows from the span', () => {
    const rows = [
      reading('2026-10-12', { sample_id: 900 }),
      { depth_to_water_bgs: 5.5 },
      wl('2021-03-04', 12.25),
    ]
    expect(
      model({
        observations: rows,
        printedAt: new Date('2026-12-09T12:00:00Z'),
      }).yearSpan
    ).toBe('2021\u20132026')
    expect(yearSpanOf([rows[2]!], 2026)).toBe('2021\u20132026')
  })
})

describe('readings (page-2 table rows)', () => {
  it('orders newest-first from the same set as page 1, no MP column', () => {
    const older = wl('2021-03-04', 118.5)
    const newer = wl('2026-09-30', 96.25)
    const m = model({ observations: [older, newer] })
    expect(m.readings).toEqual([
      { date: '09/30/2026', bgs: '96.25', status: 'Water level not affected' },
      { date: '03/04/2021', bgs: '118.50', status: 'Water level not affected' },
    ])
    for (const row of m.readings) expect(Object.keys(row)).not.toContain('mp')
  })

  it('keeps dry rows and drops chemistry-only rows', () => {
    const m = model({
      observations: [
        reading('2026-10-12', { sample_id: 900 }),
        reading('2024-03-12', { groundwater_level_reason: 'Dry ', depth_to_water_bgs: null }),
      ],
    })
    expect(m.readings).toEqual([{ date: '03/12/2024', bgs: '', status: 'Dry' }])
  })

  it('caps at READINGS_ROW_LIMIT newest rows and invents none', () => {
    const rows = Array.from({ length: 25 }, (_, i) => wl(`${2000 + i}-01-15`, i))
    const m = model({ observations: rows })
    expect(m.readings).toHaveLength(READINGS_ROW_LIMIT)
    expect(m.readings[0].bgs).toBe('24.00')
  })

  it('renders empty for no observations', () => {
    expect(model().readings).toEqual([])
  })
})

describe('lastRecorded / depthUnit', () => {
  it('uses the newest numeric depth_to_water_bgs, not MP-adjusted or MP height', () => {
    const older = wl('2021-03-04', 118.5)
    const newerNoDepth = reading('2026-10-12', { sample_id: 900 })
    const newest = reading('2026-09-30', {
      depth_to_water_bgs: 96.2,
      measuring_point_height: 2.1,
      unit: 'ftbgs',
    })
    const m = model({ observations: [newest, older, newerNoDepth] })
    expect(m.lastRecorded).toBe('Last recorded: 96.20 ft (09/30/2026)')
    expect(m.depthUnit).toBe('ft')
  })

  it('honors a metric newest reading', () => {
    const m = model({
      observations: [reading('2026-05-01', { depth_to_water_bgs: 29.3, unit: 'm' })],
    })
    expect(m.lastRecorded).toBe('Last recorded: 29.30 m (05/01/2026)')
    expect(m.depthUnit).toBe('m')
  })

  it('is empty when no numeric depth exists', () => {
    const m = model({
      observations: [reading('2024-03-12', { groundwater_level_reason: 'Dry', depth_to_water_bgs: null })],
    })
    expect(m.lastRecorded).toBe('')
  })
})

describe('fieldStaff (sanitized staff privacy)', () => {
  const staffContact = {
    id: 42,
    name: 'Ethan Mamer',
    release_status: 'public',
    created_at: new Date(),
    emails: [{ id: 1, email: 'ethan.mamer@example.org', release_status: 'public' }],
    phones: [
      { id: 2, phone_number: '(575) 646-7339', phone_type: 'work', release_status: 'public' },
      { id: 3, phone_number: '575-555-0148', phone_type: 'Mobile', release_status: 'public' },
    ],
    addresses: [
      {
        id: 4,
        address_line_1: '1300 Louisiana St',
        city: 'Socorro',
        state: 'NM',
        postal_code: '87801',
        country: 'US',
        release_status: 'public',
      },
    ],
  } as any

  it('exposes only name + mobile on the model footer staff', () => {
    const m = model({ fieldStaffContact: staffContact })
    expect(m.fieldStaff).toEqual({ name: 'Ethan Mamer', mobile: '(575) 555-0148' })
    const serialized = JSON.stringify(m.fieldStaff)
    expect(serialized).not.toContain('ethan.mamer@example.org')
    expect(serialized).not.toContain('(575) 646-7339')
    expect(serialized).not.toContain('Socorro')
  })

  it('applies sanitizeContact when confidential viewing is off', () => {
    const privateStaff = {
      ...staffContact,
      release_status: 'private',
      emails: [{ id: 1, email: 'ethan.mamer@example.org', release_status: 'private' }],
      phones: [
        { id: 2, phone_number: '(575) 646-7339', phone_type: 'work', release_status: 'private' },
        { id: 3, phone_number: '575-555-0148', phone_type: 'Mobile', release_status: 'private' },
      ],
    } as any
    const m = model({ fieldStaffContact: privateStaff, includeConfidentialContacts: false })
    expect(m.fieldStaff).toEqual({ name: 'Confidential Contact', mobile: '' })
    expect(JSON.stringify(m.fieldStaff)).not.toContain('ethan.mamer@example.org')
    expect(JSON.stringify(m.fieldStaff)).not.toContain('555-0148')
  })

  it('is undefined when no field staff contact is supplied', () => {
    expect(model().fieldStaff).toBeUndefined()
  })
})

describe('page-1 model output unchanged', () => {
  const printedAt = new Date('2026-12-19T12:00:00Z')
  const contacts = [
    { id: 1, name: 'Primary Person', contact_type: 'primary', release_status: 'public' },
  ] as any[]
  const observations = [
    wl('2026-09-30', 96.25),
    reading('2024-03-12', { groundwater_level_reason: 'Dry', depth_to_water_bgs: null }),
  ]

  it('keeps every existing page-1 field identical when the new inputs are supplied', () => {
    const a = model({ contacts, observations, printedAt }) as any
    const b = model({
      contacts,
      observations,
      printedAt,
      fieldStaffContact: { id: 42, name: 'Ethan Mamer', release_status: 'public' },
      yearSpan: '2019\u20132025',
    }) as any
    const pageOneKeys = [
      'printed',
      'primaryContact',
      'secondaryContact',
      'lastRows',
      'previous',
      'equipment',
      'siteNotes',
      'measuringNotes',
      'images',
      'depthUnit',
    ]
    for (const key of pageOneKeys) {
      expect(JSON.stringify(b[key]), key).toBe(JSON.stringify(a[key]))
    }
    expect(b.lastRows[0]).toEqual({
      date: '09/30/2026',
      dtw: '98.35',
      method: '',
      status: 'Water level not affected',
      staff: '',
      siteNotes: '',
    })
    expect(b.previous).toBe('Previous DTW Below MP: 98.35 ft (09/30/2026)')
    expect(b.printed).toBe('12/19/2026')
    expect(Object.keys(b).sort()).toEqual(
      [...pageOneKeys, 'fieldStaff', 'lastRecorded', 'readings', 'yearSpan'].sort()
    )
  })
})
