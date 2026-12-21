import { createElement } from 'react'
import { pdf } from '@react-pdf/renderer'
import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import * as crypto from 'node:crypto'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import mockupFixture from '../../../scripts/fcn-fixtures/mockup-p1.json'
import parityContract from '../../../scripts/fcn-fixtures/parity-p1-contract.json'
import { FieldCompilationNotesPdf } from '@/components/pdf/FieldCompilationNotesPdf'
import { buildWellMapsQrDataUrl } from '@/components/pdf/chemistry/wellQrCode'
import { loadPdfFonts } from '@/components/pdf/fonts'
import { pagesFor } from '@/components/pdf/fieldCompilation/FieldSheetDocument'

const run = (cmd: string, args: string[]) =>
  execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })

const which = (bin: string) => {
  try {
    return run('/bin/sh', ['-c', `command -v ${bin}`]).trim()
  } catch {
    return ''
  }
}

const hasToolchain =
  Boolean(which('pdftoppm') && which('pdftotext')) &&
  (() => {
    try {
      run('python3', ['-c', 'import PIL, numpy'])
      return true
    } catch {
      return false
    }
  })()

describe.skipIf(!hasToolchain)('BDMS-1634 page-1 parity contract (item 5)', () => {
  it(
    'renders the committed mockup fixture and matches all 14 anchors within tolerance',
    async () => {
      const pdftoppm = which('pdftoppm')

      const workdir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcn-parity-'))
      const pdfPath = path.join(workdir, 'impl.pdf')

      await loadPdfFonts()
      const mapsQrDataUrl = await buildWellMapsQrDataUrl(mockupFixture.well)
      const el = createElement(FieldCompilationNotesPdf, {
        well: mockupFixture.well,
        contacts: mockupFixture.contacts,
        assets: mockupFixture.assets,
        observations: mockupFixture.observations,
        sensorDeployments: mockupFixture.sensorDeployments,
        sampleMethodsBySampleId: mockupFixture.sampleMethodsBySampleId ?? {},
        mapsQrDataUrl,
        includeConfidentialContacts: true,
        standalone: true,
        printedAt: new Date(mockupFixture.printedAt),
      } as any)
      const blob = await pdf(el as any).toBlob()
      fs.writeFileSync(pdfPath, Buffer.from(await blob.arrayBuffer()))

      const prov = parityContract.provenance
      const mockupRepo = path.join(os.homedir(), 'workspace', 'repos', prov.repo)
      if (fs.existsSync(mockupRepo)) {
        const blobBytes = execFileSync('git', [
          '-C',
          mockupRepo,
          'cat-file',
          'blob',
          `${prov.commit}:${prov.path}`,
        ])
        const objectSha = crypto.createHash('sha1').update(blobBytes).digest('hex')
        expect(objectSha).toBe(prov.sha1)
      }

      run(pdftoppm, ['-png', '-r', String(parityContract.dpi), pdfPath, path.join(workdir, 'page')])
      const pageRasters = fs
        .readdirSync(workdir)
        .filter((f) => /^page-\d+\.png$/.test(f))
        .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]))
      // BDMS-1635: packet is field-sheet + owner leave-behind; derive the
      // expected count from the page policy, not the p1-only contract constant.
      expect(pageRasters).toHaveLength(
        pagesFor({ standalone: true, includeOwnerPage: true }).length
      )

      const extractor = path.resolve(process.cwd(), 'scripts', 'fcn-parity-anchors.py')
      const contractPath = path.resolve(
        process.cwd(),
        'scripts',
        'fcn-fixtures',
        'parity-p1-contract.json'
      )
      const raw = run('python3', [extractor, path.join(workdir, pageRasters[0]), pdfPath, contractPath])
      const measured = JSON.parse(raw) as Record<string, number | null> & {
        __errors?: Record<string, string>
      }

      const deltas: Array<[string, number]> = []
      for (const [name, anchor] of Object.entries(parityContract.anchors)) {
        const got = measured[name]
        if (got === null || got === undefined) {
          const reason = measured.__errors?.[name]
          throw new Error(
            `Anchor ${name} missing from extraction (method ${anchor.method})${reason ? `: ${reason}` : ''}`
          )
        }
        deltas.push([name, Math.abs(got - anchor.pt)])
      }
      const worst = deltas.map(([n, d]) => `${n}=${d.toFixed(2)}pt`).join(' ')
      console.log(`parity deltas: ${worst}`)
      for (const [, d] of deltas) expect(d).toBeLessThanOrEqual(parityContract.tolerancePt)

      const text = run('pdftotext', ['-f', '1', '-l', '1', pdfPath, '-'])
      const lines = text.split('\n')
      const wrap = parityContract.wrapContract
      let wrapOk = false
      for (let i = 0; i + 1 < lines.length; i++) {
        if (
          lines[i].trimEnd().endsWith(wrap.line1EndsWith) &&
          lines[i + 1].trimStart().startsWith(wrap.line2StartsWith)
        ) {
          wrapOk = true
          break
        }
      }
      expect(wrapOk).toBe(true)
    },
    180_000
  )
})
