/**
 * Render-only harness for the Field Compilation Notes PDF (BDMS-1633a).
 *
 * Imports the shipped document component (src/components/pdf/FieldCompilationNotesPdf)
 * exactly as the vitest suite does and writes US-Letter PDFs with react-pdf's
 * Node renderer. No application source is touched; this file only consumes it.
 *
 * Run via vite-node so the repo's Vite + tsconfig-paths resolution picks up the
 * `@/` aliases used inside the component tree (no new deps, no build step):
 *
 *   node_modules/.bin/vite-node scripts/render-fcn.ts \
 *     --fixtures src/test/fcn/fixtures --out <dir>
 *
 * renders every frozen fixture twice (<name>-72.pdf, <name>-150.pdf: the raster
 * resolution each is compared at), each with the fixture's fixed `printedAt`
 * passed as the component's `printedAt` prop (BDMS-1634; the render is also
 * wrapped in `withFixedNow` for any other wall-clock reads), and writes
 * <dir>/manifest.json.
 * `node scripts/fcn-diff.mjs <before> <after>` compares two such directories.
 *
 * Page contract at this cut (BDMS-1635): `pagesFor` in FieldSheetDocument.tsx
 * decides pages per sheet — owner-on fixtures print 2, explicit owner-off
 * (06/07 and batch 12) print 1. Expected count = sheets × pagesFor(...).length,
 * asserted per fixture; the mockup page-2 fixture is 16-mockup-p2.
 */

import { spawnSync } from 'node:child_process'
import fs, { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderToBuffer } from '@react-pdf/renderer'
import { createElement } from 'react'
import type { IContact, IWell } from '@/interfaces/ocotillo'

// App modules load lazily (main): their import graph reads Vite's
// `import.meta.env`, which only vite-node provides. Under tsx / plain node the
// script re-runs itself through vite-node first (see main).
const loadApp = async () => ({
  ...(await import('../src/components/pdf/FieldCompilationNotesPdf')),
  ...(await import('../src/components/pdf/fieldCompilation/FieldSheetDocument')),
  ...(await import('../src/components/pdf/OcotilloDocument')),
  ...(await import('../src/components/pdf/chemistry/wellQrCode')),
  ...(await import('../src/components/pdf/fonts')),
  ...(await import('../src/pages/ocotillo/thing/hydrographDatasource')),
  ...(await import('./reference/fcn-hydrograph.reference')),
})
type App = Awaited<ReturnType<typeof loadApp>>
let FieldCompilationNotesPdf: App['FieldCompilationNotesPdf']
let OcotilloDocument: App['OcotilloDocument']
let pagesFor: App['pagesFor']
let buildWellMapsQrDataUrl: App['buildWellMapsQrDataUrl']
let buildWeaverQrDataUrl: App['buildWeaverQrDataUrl']
let loadPdfFonts: App['loadPdfFonts']
let buildHydrographDatasource: App['buildHydrographDatasource']
let fieldSheetHydrographDataUrl: App['fieldSheetHydrographDataUrl']

const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)
const REACT_PDF_VERSION = require('@react-pdf/renderer/package.json').version as string

// ─── Clock (decision D3=A) ─────────────────────────────────────────────────
// BDMS-1634 gives the component a real `printedAt` prop (default: wall clock),
// and the harness pins it per fixture (`fixture.printedAt`). The Date stub
// stays as a belt-and-braces pin for any other wall-clock read during render;
// rendering a pair across midnight would differ on every page otherwise.
const RealDate = globalThis.Date

async function withFixedNow<T>(iso: string, fn: () => Promise<T>): Promise<T> {
  const fixed = new RealDate(iso).getTime()
  class FixedDate extends RealDate {
    constructor(...args: any[]) {
      // @ts-expect-error variadic super
      super(...(args.length ? args : [fixed]))
    }
    static now() {
      return fixed
    }
  }
  globalThis.Date = FixedDate as DateConstructor
  try {
    return await fn()
  } finally {
    globalThis.Date = RealDate
  }
}

// ─── Fixture mode ───────────────────────────────────────────────────────────

const argValue = (flag: string): string | undefined => {
  const i = process.argv.indexOf(flag)
  return i >= 0 ? process.argv[i + 1] : undefined
}

/** One well's frozen sheet data (src/test/fcn/fixtures/*.json). */
type FixtureSheet = {
  well: IWell
  contacts: IContact[]
  assets: unknown[]
  observations: unknown[]
  sensorDeployments: unknown[]
  sampleMethodsBySampleId?: Record<number, string>
  sampleContactsBySampleId?: Record<string, IContact | null>
  /** Repo-relative PNG path, or null for an empty chart box. */
  hydrograph?: string | null
  /** Explicit page-1 QR override (data URI); when omitted it is built from the well coordinates. */
  mapsQrDataUrl?: string | null
  /** BDMS-1635 owner-page inputs: sanitized footer staff and history year span. */
  fieldStaffContact?: IContact
  yearSpan?: string
  /** Page-2 Weaver QR override (data URI); when omitted the harness builds it
   *  from the well name via buildWeaverQrDataUrl (R6). */
  qrDataUrl?: string | null
}
/** Only the keys the component still accepts are read. */
type FixtureOptions = {
  standalone: boolean
  /** BDMS-1635 page policy: honored per fixture; omitted means the component
   *  default (true — single-well default ON). Owner-off fixtures set false. */
  includeOwnerPage?: boolean
  includeConfidentialContacts?: boolean
}
type Fixture = FixtureSheet & {
  name: string
  description: string
  printedAt: string
  options: FixtureOptions
  /** Batch fixture: several wells in one parent document. */
  batch?: FixtureSheet[]
}

/**
 * The props the app passes for one well, from frozen data. `printedAt` comes
 * from the fixture (BDMS-1634); `fieldStaffContact`/`yearSpan` feed the owner
 * page model (BDMS-1635). R6: the page-2 Weaver QR is supplied by the boundary
 * helper buildWeaverQrDataUrl(well.name) (fixture override wins when present);
 * absent/null well names keep printing no QR image. R2: the hydrograph comes
 * from the fixture's own ordered observations through the production series
 * builder + print options, rendered headless by scripts/reference/fcn-hydrograph.reference.ts.
 */
const fixtureSheet = async (
  sheet: FixtureSheet,
  options: FixtureOptions,
  printedAt: string,
  key?: number
) =>
  createElement(FieldCompilationNotesPdf, {
    key,
    well: sheet.well,
    contacts: sheet.contacts,
    assets: sheet.assets,
    observations: sheet.observations,
    sensorDeployments: sheet.sensorDeployments,
    hydrographImage: await sheetHydrographImage(sheet),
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
    fieldStaffContact: sheet.fieldStaffContact,
    yearSpan: sheet.yearSpan,
    includeConfidentialContacts: options.includeConfidentialContacts === true,
    standalone: options.standalone,
    includeOwnerPage: options.includeOwnerPage !== false,
    printedAt: new Date(printedAt),
  } as any)

/**
 * BDMS-1635 R2: the harness supplies the page-2 chart itself — the fixture's
 * ordered observations go through buildHydrographDatasource + the one print
 * options builder, then render headless via ECharts SSR (scripts/reference/fcn-hydrograph.reference.ts,
 * no DOM). `hydrograph: null` is the fixture availability switch; a non-null
 * fixture with no water-level series yields no chart (blank box), matching
 * the HTML twin's "Hydrograph unavailable" state.
 */
const sheetHydrographImage = async (
  sheet: FixtureSheet
): Promise<string | null> => {
  if (sheet.hydrograph === null) return null
  return fieldSheetHydrographDataUrl(
    buildHydrographDatasource(sheet.well, sheet.observations)
  )
}

const fixtureDocument = async (fixture: Fixture) => {
  const sheets = fixture.batch ?? [fixture]
  const elements = await Promise.all(
    sheets.map((sheet, i) =>
      fixtureSheet(sheet, fixture.options, fixture.printedAt, i)
    )
  )
  // Standalone: the component is the document. Embedded: bare pages inside a
  // parent document, as the batch export renders them.
  return fixture.options.standalone && sheets.length === 1
    ? elements[0]
    : createElement(
        OcotilloDocument,
        { title: fixture.name, subject: 'Batch Well Field Data Report' },
        ...elements
      )
}

// BDMS-1635: the page policy lives in the component (pagesFor); the harness
// mirrors it so the assertion checks the contract, not a constant.
const pagesPerSheet = (options: FixtureOptions): number =>
  pagesFor({
    standalone: options.standalone,
    includeOwnerPage: options.includeOwnerPage !== false,
  }).length

async function renderFixtures(dir: string, out: string): Promise<void> {
  await fs.mkdir(out, { recursive: true })
  const names = (await fs.readdir(dir))
    .filter((f) => f.endsWith('.json'))
    .sort()
  const manifest: Array<Record<string, unknown>> = []
  const wrongPageCounts: string[] = []
  let pdfCount = 0
  for (const file of names) {
    const fixture = JSON.parse(
      await readFile(path.join(dir, file), 'utf8')
    ) as Fixture
    const files: Record<string, number> = {}
    // Page contract (BDMS-1635): sheets × pagesFor({includeOwnerPage}); the
    // per-fixture option is authoritative (omitted ⇒ component default true).
    const expectedPages =
      (fixture.batch ?? [fixture]).length * pagesPerSheet(fixture.options)
    // Two renders: each is rasterised at its own resolution, and the pair
    // doubles as a determinism check.
    for (const dpi of [72, 150]) {
      // Document construction (incl. the R2 chart export's default visit-year
      // clock read) runs under the same fixed now as the render, so both are
      // deterministic per fixture.
      const document = await withFixedNow(fixture.printedAt, () =>
        fixtureDocument(fixture)
      )
      const buffer = await withFixedNow(fixture.printedAt, () =>
        renderToBuffer(document as any)
      )
      const name = `${fixture.name}-${dpi}.pdf`
      await writeFile(path.join(out, name), buffer)
      files[name] = buffer.length
      pdfCount++
      const pages = (
        buffer.toString('latin1').match(/\/Type\s*\/Page(?!s)/g) ?? []
      ).length
      if (pages !== expectedPages)
        wrongPageCounts.push(
          `${name}: ${pages} pages, expected ${expectedPages}`
        )
    }
    manifest.push({
      name: fixture.name,
      description: fixture.description,
      printedAt: fixture.printedAt,
      options: fixture.options,
      sheets: (fixture.batch ?? [fixture]).length,
      pages: expectedPages,
      reactPdf: REACT_PDF_VERSION,
      node: process.version,
      files,
    })
    console.log(
      `fixture ${fixture.name}: ${Object.entries(files)
        .map(([f, b]) => `${f} ${b} B`)
        .join(', ')} (${expectedPages} pages)`
    )
  }
  await writeFile(
    path.join(out, 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`
  )
  console.log(
    `Rendered ${manifest.length} fixtures, ${pdfCount} PDFs -> ${out}`
  )
  if (wrongPageCounts.length) {
    throw new Error(`page contract broken:\n  ${wrongPageCounts.join('\n  ')}`)
  }
  console.log(
    `Page contract: sheets × pagesFor({includeOwnerPage}) asserted for ${manifest.length} fixtures (BDMS-1635)`
  )
}

async function main(): Promise<void> {
  if (!(import.meta as { env?: unknown }).env && !process.env.FCN_VITE_NODE) {
    const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
    const run = spawnSync(
      path.join(root, 'node_modules/.bin/vite-node'),
      [fileURLToPath(import.meta.url), ...process.argv.slice(2)],
      {
        stdio: 'inherit',
        cwd: root,
        env: { ...process.env, FCN_VITE_NODE: '1' },
      }
    )
    process.exit(run.status ?? 1)
  }
  ;({
    FieldCompilationNotesPdf,
    OcotilloDocument,
    pagesFor,
    buildWellMapsQrDataUrl,
    buildWeaverQrDataUrl,
    loadPdfFonts,
    buildHydrographDatasource,
    fieldSheetHydrographDataUrl,
  } = await loadApp())
  await loadPdfFonts()

  const fixturesArg = argValue('--fixtures')
  if (!fixturesArg) {
    console.error(
      'usage: node_modules/.bin/vite-node scripts/render-fcn.ts --fixtures <dir> --out <dir>'
    )
    process.exit(2)
  }
  await renderFixtures(fixturesArg, argValue('--out') ?? '/tmp/fcn-fixtures')
}

// Awaited at top level: vite-node closes its module server once the entry
// module finishes evaluating, and main() loads the app modules lazily.
await main().catch((err) => {
  console.error('render-fcn: failed to write PDF')
  console.error(err)
  process.exit(1)
})
