/**
 * Render-only harness for the Field Compilation Notes HTML twin (ADA Path C,
 * phase P1+P2). Mirrors scripts/render-fcn.ts's fixture plumbing, but renders
 * through headless Chrome + pikepdf post-pass instead of react-pdf:
 *
 *   node_modules/.bin/vite-node scripts/render-fcn-html.ts \
 *     --fixtures src/test/fcn/fixtures --out /tmp/fcn-html-out \
 *     [--names 01-full-contacts,04-no-coordinates]
 *
 * Per fixture (or batch sheet): build the model with the app's own
 * `buildFieldSheetModel` + format helpers, emit semantic HTML per
 * scripts/fcn-html-output.ts, print with the machine's headless Chrome
 * (`--print-to-pdf`, same flags as OcotilloMockups/assets/render.sh), then run
 * scripts/ada/pdfua_post.py (artifact wrap + XMP/pdfuaid:part=1). Every output
 * must pass `tools/ada-pdf-check.py` with PDF/UA-1 PASS and 100% tagging, and
 * print the page contract (`pagesFor`: field-sheet [+ owner] per sheet).
 *
 * Writes <out>/manifest.json recording pages, bytes, and both checks per file.
 * Additive: no existing src component, style or test is modified.
 */

import { spawnSync } from 'node:child_process'
import fs, { readFile, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { IContact, IWell } from '@/interfaces/ocotillo'
import type { SensorDeploymentRow } from '@/utils'

const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const VENV_PY = '/Users/robbalch/workspace/tools/ada/venv/bin/python'
const ADA_CHECK = '/Users/robbalch/workspace/tools/ada-pdf-check.py'

// ─── Fixture plumbing (same shapes as scripts/render-fcn.ts) ────────────────

type FixtureSheet = {
  well: IWell
  contacts: IContact[]
  assets: unknown[]
  observations: unknown[]
  sensorDeployments: SensorDeploymentRow[]
  sampleMethodsBySampleId?: Record<number, string>
  /** Backend-resolved page-2 staff contact (fixture-only field). */
  fieldStaffContact?: IContact
  /** Full-history year span for the chart title (fixture-only field). */
  yearSpan?: string
  /** Repo-relative PNG path, or null for "Hydrograph unavailable". */
  hydrograph?: string | null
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

// ─── Chrome print + post-pass + checks ──────────────────────────────────────

const run = (cmd: string, args: string[]): { status: number; out: string } => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  return { status: r.status ?? 1, out: `${r.stdout ?? ''}${r.stderr ?? ''}` }
}

const chromePrint = (htmlPath: string, pdfPath: string): number => {
  const r = spawnSync(
    CHROME,
    [
      '--headless',
      '--disable-gpu',
      '--no-pdf-header-footer',
      `--print-to-pdf=${pdfPath}`,
      '--virtual-time-budget=10000',
      `file://${htmlPath}`,
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  )
  if ((r.status ?? 1) !== 0) throw new Error(`chrome print failed (${r.status}): ${r.stderr}`)
  return fs ? 0 : 0
}

/** Page count via pikepdf (Chrome PDFs use object streams; pdfinfo regex lies). */
const pdfPages = (pdf: string): number => {
  const r = run(VENV_PY, [
    '-c',
    `import sys,pikepdf;print(len(pikepdf.open(sys.argv[1]).pages))`,
    pdf,
  ])
  if (r.status !== 0) throw new Error(`pdfPages failed: ${r.out}`)
  return Number(r.out.trim())
}

/** PDF/UA-1 gate: must exit 0 with PASS and a 100.0% tagging rate. */
const adaCheck = (pdf: string): { ok: boolean; out: string } => {
  const r = run(VENV_PY, [ADA_CHECK, pdf])
  const pass = /PDF\/UA-1:\s*PASS/.test(r.out) && r.out.includes('tagging rate: 100.0%')
  return { ok: pass && r.status === 0, out: r.out.trim() }
}

/** pdftotext sanity: extraction must be non-empty and carry the sheet title. */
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

// ─── Fixture → HTML ──────────────────────────────────────────────────────────

async function sheetHtml(
  sheet: FixtureSheet,
  options: FixtureOptions,
  printedAtIso: string
): Promise<{ page1: string; owner?: string }> {
  const [
    { buildFieldSheetModel },
    qr,
    { buildPdfFilename },
  ] = await Promise.all([
    import('../src/components/pdf/fieldCompilation/model/buildFieldSheetModel'),
    import('../src/components/pdf/chemistry/wellQrCode'),
    import('../src/utils/BuildPdfFilename'),
  ])

  const model = buildFieldSheetModel({
    well: sheet.well,
    contacts: sheet.contacts,
    assets: sheet.assets as never,
    observations: sheet.observations as never,
    sensorDeployments: sheet.sensorDeployments,
    sampleMethodsBySampleId: sheet.sampleMethodsBySampleId ?? {},
    includeConfidentialContacts: options.includeConfidentialContacts ?? true,
    yearSpan: sheet.yearSpan,
    printedAt: new Date(printedAtIso),
  })

  const [mapsQrDataUrl, weaverQrDataUrl] = await Promise.all([
    qr.buildWellMapsQrDataUrl(sheet.well),
    qr.buildWeaverQrDataUrl(sheet.well.name),
  ])

  // Hydrograph: fixture PNG path -> data URL (same plumbing as render-fcn.ts).
  let hydrographImage: string | null = null
  if (sheet.hydrograph) {
    const buf = await readFile(path.join(REPO_ROOT, sheet.hydrograph))
    hydrographImage = `data:image/png;base64,${buf.toString('base64')}`
  }

  const { fieldSheetPageHtml, ownerPageHtml } = await import('./fcn-html-output')
  return {
    page1: fieldSheetPageHtml({ well: sheet.well, model, mapsQrDataUrl }),
    owner: ownerPageHtml({
      well: sheet.well,
      model,
      hydrographImage,
      qrDataUrl: weaverQrDataUrl ?? undefined,
      fieldStaffContact: sheet.fieldStaffContact,
      weaverUrl: (await import('../src/utils/wellPublicUrls')).buildWeaverLocationUrl(sheet.well.name),
    }),
  }
}

async function renderFixtures(dir: string, out: string, only?: Set<string>): Promise<void> {
  await fs.mkdir(out, { recursive: true })
  const names = (await fs.readdir(dir))
    .filter((f) => f.endsWith('.json'))
    .sort()
    .filter((f) => !only || only.has(f.replace(/\.json$/, '')))
  if (!names.length) throw new Error(`no fixtures matched ${dir} (${[...only ?? []].join(',')})`)

  const manifest: Array<Record<string, unknown>> = []
  const failures: string[] = []
  for (const file of names) {
    const fixture = JSON.parse(await readFile(path.join(dir, file), 'utf8')) as Fixture
    const sheets = fixture.batch ?? [fixture]

    // Page contract (FieldSheetDocument.pagesFor): field-sheet [+ owner]/sheet.
    const includeOwnerPage = fixture.options.includeOwnerPage ?? false
    const expectedPages = sheets.length * (includeOwnerPage ? 2 : 1)

    const pages: string[] = []
    for (const sheet of sheets) {
      const html = await sheetHtml(sheet, fixture.options, fixture.printedAt)
      pages.push(html.page1)
      if (includeOwnerPage) pages.push(html.owner!)
    }

    const { buildSheetHtml } = await import('./fcn-html-output')
    const html = buildSheetHtml({ pages })
    const htmlPath = path.join(out, `${fixture.name}.html`)
    const rawPath = path.join(out, `${fixture.name}.raw.pdf`)
    const pdfPath = path.join(out, `${fixture.name}.pdf`)
    await writeFile(htmlPath, html)
    chromePrint(htmlPath, rawPath)

    // Post-pass (idempotent): artifact-wrap leftovers + XMP/pdfuaid:part=1.
    const standaloneSingle = fixture.options.standalone && sheets.length === 1
    const { buildPdfFilename } = await import('../src/utils/BuildPdfFilename')
    const title = standaloneSingle
      ? buildPdfFilename(fixture.well, new Date(fixture.printedAt))
      : fixture.name
    const post = run(VENV_PY, [
      path.join(REPO_ROOT, 'scripts/ada/pdfua_post.py'),
      rawPath,
      pdfPath,
      '--title',
      title,
    ])
    if (post.status !== 0) throw new Error(`pdfua_post failed: ${post.out}`)

    // Checks: page count, PDF/UA-1 PASS + 100% tagging, pdftotext sanity.
    const pagesGot = pdfPages(pdfPath)
    const ada = adaCheck(pdfPath)
    const txt = textSanity(pdfPath)
    const stat = await fs.stat(pdfPath)
    if (pagesGot !== expectedPages)
      failures.push(`${fixture.name}: ${pagesGot} pages, expected ${expectedPages}`)
    if (!ada.ok) failures.push(`${fixture.name}: ada-pdf-check not clean`)
    if (!txt.ok) failures.push(`${fixture.name}: pdftotext sanity failed`)

    manifest.push({
      name: fixture.name,
      description: fixture.description,
      printedAt: fixture.printedAt,
      options: fixture.options,
      sheets: sheets.length,
      expectedPages,
      pdfPages: pagesGot,
      bytes: stat.size,
      title,
      file: path.basename(pdfPath),
      adaCheck: ada.out,
      pdftotextFirstLine: txt.firstLine,
    })
    console.log(
      `fixture ${fixture.name}: pages ${pagesGot}/${expectedPages}, ${stat.size} B, ` +
        `ada-pdf-check ${ada.ok ? 'PASS 100.0%' : 'FAIL'}`
    )
    if (!ada.ok) console.log(ada.out.split('\n').slice(0, 6).map((l) => '  ' + l).join('\n'))
  }

  await writeFile(path.join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  console.log(`Rendered ${manifest.length} fixtures -> ${out}`)
  if (failures.length) {
    console.error('gate failures:\n  ' + failures.join('\n  '))
    process.exit(1)
  }
  console.log('Gate: page contract, PDF/UA-1 PASS @ 100.0% tagging, pdftotext sanity — all clean')
}

// ─── Live well mode (ADA brief item 4): the running API instead of fixtures ──

const envApiUrl = (): string | undefined => {
  for (const f of ['.env.development.local', '.env.development']) {
    try {
      const txt = readFileSync(path.join(REPO_ROOT, f), 'utf8')
      const m = txt.match(/^VITE_OCOTILLO_API_URL=(.+)$/m)
      if (m) return m[1].trim()
    } catch {
      /* file absent */
    }
  }
  return undefined
}

async function renderLive(thingId: string, out: string): Promise<void> {
  await fs.mkdir(out, { recursive: true })
  const apiUrl = argValue('--api') ?? envApiUrl()
  if (!apiUrl) throw new Error('no API URL (--api or VITE_OCOTILLO_API_URL in .env*)')
  const detailsResp = await fetch(`${apiUrl}/thing/water-well/${thingId}/details`)
  if (!detailsResp.ok) throw new Error(`details ${detailsResp.status}`)
  const details = (await detailsResp.json()) as {
    well: IWell
    contacts: IContact[]
    sensors: unknown[]
    deployments: unknown[]
    field_events: unknown[]
  }

  const [
    { buildSensorDeploymentRows },
    compilation,
    sheetMod,
    qr,
    utilsIdx,
    wellUrls,
  ] = await Promise.all([
    import('../src/utils/SensorDeploymentRows'),
    import('../src/hooks/useWellCompilationData'),
    import('./fcn-html-output'),
    import('../src/components/pdf/chemistry/wellQrCode'),
    import('../src/utils/index'),
    import('../src/utils/wellPublicUrls'),
  ])
  const { buildFieldSheetModel } = await import(
    '../src/components/pdf/fieldCompilation/model/buildFieldSheetModel'
  )

  // Adapter: rows + year span from the same field events the app prints.
  const model = compilation.buildWellCompilationModel({
    well: details.well,
    fieldEvents: details.field_events as never[],
  })
  const sheet = buildFieldSheetModel({
    well: details.well,
    contacts: details.contacts,
    assets: [], // photo endpoint currently 500s for this env (ADA-LIVE brief)
    observations: model.rows as never,
    sensorDeployments: buildSensorDeploymentRows(
      details.deployments as never[],
      details.sensors as never[]
    ),
    sampleMethodsBySampleId: {},
    includeConfidentialContacts: true,
    yearSpan: model.yearSpan,
  })

  const [mapsQrDataUrl, weaverQrDataUrl] = await Promise.all([
    qr.buildWellMapsQrDataUrl(details.well),
    qr.buildWeaverQrDataUrl(details.well.name),
  ])
  // Hydrograph (P1.1 fix 1): pure-TS port of the print-mode chart geometry
  // (scripts/fcn-hydrograph.ts) rendered through ECharts SVG SSR — same series,
  // options and whole-year axis logic as useHydrographPdf().build(); visitYear
  // defaults to the current year exactly like the react-pdf path.
  const { fieldSheetHydrographDataUrl } = await import('./fcn-hydrograph')
  const hydrographImage = fieldSheetHydrographDataUrl(model.chartSeries)
  const pages = [
    sheetMod.fieldSheetPageHtml({ well: details.well, model: sheet, mapsQrDataUrl }),
    sheetMod.ownerPageHtml({
      well: details.well,
      model: sheet,
      hydrographImage,
      qrDataUrl: weaverQrDataUrl ?? undefined,
      fieldStaffContact: (details as { fieldStaffContact?: IContact }).fieldStaffContact,
      weaverUrl: wellUrls.buildWeaverLocationUrl(details.well.name),
    }),
  ]

  const html = sheetMod.buildSheetHtml({ pages })
  const htmlPath = path.join(out, `live-${details.well.name}.html`)
  const rawPath = path.join(out, `live-${details.well.name}.raw.pdf`)
  const pdfPath = path.join(out, `live-${details.well.name}.pdf`)
  await writeFile(htmlPath, html)
  chromePrint(htmlPath, rawPath)
  const { buildPdfFilename } = utilsIdx
  const post = run(VENV_PY, [
    path.join(REPO_ROOT, 'scripts/ada/pdfua_post.py'),
    rawPath,
    pdfPath,
    '--title',
    buildPdfFilename(details.well),
  ])
  if (post.status !== 0) throw new Error(`pdfua_post failed: ${post.out}`)

  const pagesGot = pdfPages(pdfPath)
  const ada = adaCheck(pdfPath)
  const txt = textSanity(pdfPath)
  console.log(
    `live ${details.well.name}: pages ${pagesGot}/2, ada-pdf-check ${ada.ok ? 'PASS 100.0%' : 'FAIL'}`
  )
  if (!ada.ok || pagesGot !== 2 || !txt.ok) process.exit(1)
}

async function main(): Promise<void> {
  if (!(import.meta as { env?: unknown }).env && !process.env.FCN_VITE_NODE) {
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
    if (!argValue('--live')) {
      console.error(
        'usage: node_modules/.bin/vite-node scripts/render-fcn-html.ts --fixtures <dir> --out <dir> [--names a,b]'
      )
      process.exit(2)
    }
  }
  const out = argValue('--out') ?? '/tmp/fcn-html-out'
  if (argValue('--live')) {
    await renderLive(argValue('--live')!, out)
    return
  }
  const names = argValue('--names')
  await renderFixtures(fixturesArg, out, names ? new Set(names.split(',')) : undefined)
}

await main().catch((err) => {
  console.error('render-fcn-html: failed')
  console.error(err)
  process.exit(1)
})
