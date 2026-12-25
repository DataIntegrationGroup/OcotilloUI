import { describe, expect, it } from 'vitest'
import fixture from '@/test/fcn/fixtures/01-full-contacts.json'
import {
  buildFieldSheetHtmlDocument,
  buildFieldSheetHtmlDocuments,
  type FieldSheetHtmlArgs,
} from '@/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument'
import { buildSheetHtml } from '@/components/pdf/fieldCompilation/html/fcnHtmlOutput'

const baseArgs = {
  well: fixture.well,
  contacts: fixture.contacts,
  assets: fixture.assets,
  observations: fixture.observations,
  sensorDeployments: fixture.sensorDeployments,
  sampleMethodsBySampleId: fixture.sampleMethodsBySampleId,
  includeConfidentialContacts: false,
  standalone: fixture.options.standalone,
  includeOwnerPage: fixture.options.includeOwnerPage,
  fieldStaffContact: fixture.fieldStaffContact,
  yearSpan: fixture.yearSpan,
  printedAt: new Date(fixture.printedAt),
  chartSeries: [],
} as unknown as FieldSheetHtmlArgs

describe('field-sheet HTML title', () => {
  it('escapes the single-sheet document title', () => {
    const html = buildFieldSheetHtmlDocument({
      ...baseArgs,
      title: 'Well <42> & notes',
    })
    expect(html).toContain('<title>Well &lt;42&gt; &amp; notes</title>')
  })

  it('propagates the document title through the batch builder', () => {
    const html = buildFieldSheetHtmlDocuments([
      { ...baseArgs, title: 'Batch title' },
      { ...baseArgs, title: 'Batch title' },
    ])
    expect(html).toContain('<title>Batch title</title>')
  })

  it('keeps the default title when none is supplied', () => {
    const html = buildSheetHtml({ pages: ['<div />'] })
    expect(html).toContain('<title>Field Compilation Notes</title>')
  })
})
