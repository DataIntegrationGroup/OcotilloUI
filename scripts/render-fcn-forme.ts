
import { spawnSync } from 'node:child_process'
import fs, { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { IContact, IWell } from '@/interfaces/ocotillo'
import type { SensorDeploymentRow } from '@/utils/SensorDeploymentRows'

const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const VENV_PY = '/Users/robbalch/workspace/tools/ada/venv/bin/python'
const ADA_CHECK = '/Users/robbalch/workspace/tools/ada-pdf-check.py'

type FixtureSheet = {
  well: IWell
  contacts: IContact[]
  assets: unknown[]
  observations: unknown[]
  sensorDeployments: SensorDeploymentRow[]
  sampleMethodsBySampleId?: Record<number, string>
  sampleContactsBySampleId?: Record<string, IContact | null>
  mapsQrDataUrl?: string | null
  qrDataUrl?: string | null
  hydrograph?: string | null
  fieldStaffContact?: IContact
  yearSpan?: string
}
type FixtureOptions = {
  standalone: boolean
  includeOwnerPage?: boolean
  includeConfidentialContacts?: boolean
}
type Fixture = FixtureSheet & {
  name: string
  description: string
  printedAt: string
  options: FixtureOptions
  batch?: FixtureSheet[]
}

const argValue = (flag: string): string | undefined => {
  const i = process.argv.indexOf(flag)
  return i >= 0 ? process.argv[i + 1] : undefined
}

const run = (cmd: string, args: string[]): { status: number; out: string } => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  return { status: r.status ?? 1, out: `${r.stdout ?? ''}${r.stderr ?? ''}` }
}

const pdfPages = (pdf: string): number => {
  const r = run(VENV_PY, [
    '-c',
    'import sys,pikepdf;print(len(pikepdf.open(sys.argv[1]).pages))',
    pdf,
  ])
  if (r.status !== 0) throw new Error(`pdfPages failed: ${r.out}`)
  return Number(r.out.trim())
}

const adaCheck = (pdf: string): { ok: boolean; out: string } => {
  const r = run(VENV_PY, [ADA_CHECK, pdf])
  const pass = /PDF\/UA-1:\s*PASS/.test(r.out) && r.out.includes('tagging rate: 100.0%')
  return { ok: pass && r.status === 0, out: r.out.trim() }
}

const textSanity = (pdf: string): { ok: boolean; firstLine: string; chars: number } => {
  const r = run('pdftotext', [pdf, '-'])
  const text = r.out ?? ''
  const firstLine = text.split('\n').map((l) => l.trim()).find(Boolean) ?? ''
  return {
    ok: r.status === 0 && text.includes('Field Compilation Notes'),
    firstLine,
    chars: text.length,
  }
}

async function main(): Promise<void> {
  if (!process.env.FCN_VITE_NODE) {
    const root = REPO_ROOT
    const r = spawnSync(
      path.join(root, 'node_modules/.bin/vite-node'),
      [fileURLToPath(import.meta.url), ...process.argv.slice(2)],
      { stdio: 'inherit', cwd: root, env: { ...process.env, FCN_VITE_NODE: '1' } }
    )
    process.exit(r.status ?? 1)
  }

  const fixturesArg = argValue('--fixtures')
  if (!fixturesArg) {
    console.error('usage: vite-node scripts/render-fcn-forme.ts --fixtures <dir> --out <dir>')
    process.exit(2)
  }
  const out = argValue('--out') ?? '/tmp/fcn-1636/forme'
  const names = argValue('--names')

  const { buildFieldSheetHtmlDocument, buildFieldSheetHtmlDocuments } = await import(
    '../src/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument'
  )
  const { renderHtmlToPdf } = await import('../src/components/pdf/forme/renderer')
  const { pagesFor } = await import(
    '../src/components/pdf/fieldCompilation/FieldSheetDocument'
  )
  const { buildWellMapsQrDataUrl, buildWeaverQrDataUrl } = await import(
    '../src/components/pdf/chemistry/wellQrCode'
  )
  const { buildHydrographDatasource } = await import(
    '../src/pages/ocotillo/thing/hydrographDatasource'
  )

  await fs.mkdir(out, { recursive: true })
  const dir = path.join(REPO_ROOT, fixturesArg)
  const fixtureNames = (await fs.readdir(dir))
    .filter((f) => f.endsWith('.json'))
    .sort()
    .filter((f) => !names || names.split(',').includes(f.replace(/\.json$/, '')))
  if (!fixtureNames.length) throw new Error('no fixtures matched')

  const manifest: Array<Record<string, unknown>> = []
  const failures: string[] = []
  for (const file of fixtureNames) {
    const fixture = JSON.parse(await readFile(path.join(dir, file), 'utf8')) as Fixture
    const sheets = fixture.batch ?? [fixture]

    const includeOwnerPage = fixture.options.includeOwnerPage !== false
    const expectedPages =
      sheets.length *
      pagesFor({ standalone: fixture.options.standalone, includeOwnerPage }).length

    const title = fixture.name
    const sheetArgs = await Promise.all(
      sheets.map(async (sheet) => ({
        well: sheet.well,
        contacts: sheet.contacts,
        assets: sheet.assets as never,
        observations: sheet.observations as never,
        sensorDeployments: sheet.sensorDeployments,
        sampleMethodsBySampleId: sheet.sampleMethodsBySampleId ?? {},
        sampleContactsBySampleId: sheet.sampleContactsBySampleId,
        mapsQrDataUrl:
          sheet.mapsQrDataUrl !== undefined
            ? sheet.mapsQrDataUrl
            : await buildWellMapsQrDataUrl(sheet.well),
        qrDataUrl:
          sheet.qrDataUrl !== undefined
            ? sheet.qrDataUrl
            : await buildWeaverQrDataUrl(sheet.well.name),
        chartSeries:
          sheet.hydrograph === null
            ? []
            : buildHydrographDatasource(sheet.well, sheet.observations),
        includeConfidentialContacts: fixture.options.includeConfidentialContacts,
        standalone: fixture.options.standalone,
        includeOwnerPage,
        fieldStaffContact: sheet.fieldStaffContact,
        yearSpan: sheet.yearSpan,
        printedAt: new Date(fixture.printedAt),
        title,
      }))
    )

    const result =
      sheetArgs.length === 1
        ? await renderHtmlToPdf(buildFieldSheetHtmlDocument(sheetArgs[0]))
        : await renderHtmlToPdf(buildFieldSheetHtmlDocuments(sheetArgs))
    const lastWarnings = result.warnings
    const pdfBytes = result.pdf

    const pdfPath = path.join(out, `${fixture.name}.pdf`)
    await writeFile(pdfPath, pdfBytes)
    const pagesGot = pdfPages(pdfPath)
    const ada = adaCheck(pdfPath)
    const txt = textSanity(pdfPath)
    const stat = await fs.stat(pdfPath)
    if (pagesGot !== expectedPages)
      failures.push(`${fixture.name}: ${pagesGot} pages, expected ${expectedPages}`)
    if (!ada.ok) failures.push(`${fixture.name}: ada-pdf-check not clean`)
    if (!txt.ok) failures.push(`${fixture.name}: pdftotext sanity failed`)
    if (lastWarnings.length) failures.push(`${fixture.name}: ${lastWarnings.length} Forme warnings`)

    manifest.push({
      name: fixture.name,
      description: fixture.description,
      printedAt: fixture.printedAt,
      options: fixture.options,
      sheets: sheets.length,
      expectedPages,
      pdfPages: pagesGot,
      bytes: stat.size,
      warnings: lastWarnings,
      file: path.basename(pdfPath),
      adaCheck: ada.out,
      pdftotextFirstLine: txt.firstLine,
    })
    console.log(
      `fixture ${fixture.name}: pages ${pagesGot}/${expectedPages}, ${stat.size} B, ` +
        `ada-pdf-check ${ada.ok ? 'PASS 100.0%' : 'FAIL'}, warnings ${lastWarnings.length}`
    )
    if (!ada.ok) console.log(ada.out.split('\n').slice(0, 8).map((l) => '  ' + l).join('\n'))
    for (const w of lastWarnings.slice(0, 12)) console.log(`  warn: ${w}`)
  }

  await writeFile(path.join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  console.log(`Rendered ${manifest.length} fixtures -> ${out}`)
  if (failures.length) {
    console.error('gate failures:\n  ' + failures.join('\n  '))
    process.exit(1)
  }
  console.log('Gate: page contract, PDF/UA-1 PASS @ 100.0% tagging, pdftotext sanity — all clean')
}

main().catch((err) => {
  console.error('render-fcn-forme: failed')
  console.error(err)
  process.exit(1)
})
