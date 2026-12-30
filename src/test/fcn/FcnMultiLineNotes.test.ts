import { describe, expect, it } from 'vitest'
import fixture from '@/test/fcn/fixtures/01-full-contacts.json'
import {
  buildFieldSheetHtmlDocument,
  type FieldSheetHtmlArgs,
} from '@/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument'
import { esc, notesText, sheetCss } from '@/components/pdf/fieldCompilation/html/fcnHtmlOutput'

const multiLineWell = () => {
  const well = structuredClone(fixture.well)
  const properties = (well.current_location?.properties ?? {}) as Record<string, unknown>
  properties.notes = [
    { id: 1, note_type: 'General', content: 'First general note', created_at: '2026-10-01T00:00:00Z' },
    { id: 2, note_type: 'General', content: 'Second general note', created_at: '2026-10-02T00:00:00Z' },
  ]
  ;(well.current_location as Record<string, unknown>).properties = properties
  ;(well as Record<string, unknown>).site_notes = [
    { id: 3, note_type: 'General', content: 'Casing cap replaced 10/21.', created_at: '2026-11-02T00:00:00Z' },
    { id: 4, note_type: 'General', content: 'Gate chain repaired.', created_at: '2026-10-21T00:00:00Z' },
  ]
  return well
}

const args = (): FieldSheetHtmlArgs =>
  ({
    well: multiLineWell(),
    contacts: [],
    assets: [],
    observations: [],
    sensorDeployments: [],
    sampleMethodsBySampleId: {},
    includeConfidentialContacts: false,
    standalone: true,
    includeOwnerPage: false,
  }) as unknown as FieldSheetHtmlArgs

describe('multi-line note fields', () => {
  it('keeps newlines through esc and converts them to line breaks in note text', () => {
    expect(esc('first\nsecond')).toBe('first\nsecond')
    expect(notesText('first\nsecond')).toBe('first<br>second')
    expect(sheetCss()).toContain('.ra{')
  })

  it('renders joined note entries on separate lines in the notes box and site-notes cell', () => {
    const html = buildFieldSheetHtmlDocument(args())
    expect(html).toContain('First general note<br>Second general note')
    expect(html).toContain('Casing cap replaced 10/21.<br>Gate chain repaired.')
  })
})
