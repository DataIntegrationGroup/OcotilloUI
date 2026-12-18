
import { createElement } from 'react'
import { renderToBuffer } from '@react-pdf/renderer'
import * as fs from 'node:fs'
import mockupFixture from './scripts/fcn-fixtures/mockup-p1.json'
import { FieldCompilationNotesPdf } from '../src/components/pdf/FieldCompilationNotesPdf'
import { buildWellMapsQrDataUrl } from '../src/components/pdf/chemistry/wellQrCode'
import { loadPdfFonts, setPdfFontMetrics } from '../src/components/pdf/fonts'

const main = async () => {
  await loadPdfFonts()
  const url = await buildWellMapsQrDataUrl(mockupFixture.well)
  const el = createElement(FieldCompilationNotesPdf, {
    well: mockupFixture.well,
    contacts: mockupFixture.contacts,
    assets: mockupFixture.assets,
    observations: mockupFixture.observations,
    sensorDeployments: mockupFixture.sensorDeployments,
    sampleMethodsBySampleId: mockupFixture.sampleMethodsBySampleId ?? {},
    mapsQrDataUrl: url,
    includeConfidentialContacts: true,
    standalone: true,
    printedAt: new Date(mockupFixture.printedAt),
  } as any)
  const buf = await renderToBuffer(el as any)
  fs.writeFileSync('/tmp/fcn-cal/parity-render.pdf', buf)
  console.log('wrote parity-render.pdf', buf.length)
}
main().catch((e) => { console.error(e); process.exit(1) })
