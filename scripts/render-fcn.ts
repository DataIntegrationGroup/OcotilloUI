/**
 * Render-only harness for the Field Compilation Notes PDF.
 *
 * Imports the shipped document component (src/components/pdf/…) exactly as the
 * vitest suite does and writes a 2-page US-Letter PDF with react-pdf's
 * Node renderer. No application source is touched; this file only consumes it.
 *
 * Run via vite-node so the repo's Vite + tsconfig-paths resolution picks up the
 * `@/` aliases used inside the component tree (no new deps, no build step):
 *
 *   node_modules/.bin/vite-node scripts/render-fcn.ts <out.pdf>
 *   FCN_FIXTURE=empty node_modules/.bin/vite-node scripts/render-fcn.ts <out.pdf>
 *   FCN_FIXTURE=batch node_modules/.bin/vite-node scripts/render-fcn.ts <out.pdf>
 *   FCN_FIXTURE=null-reason …  newest reading has no level status (reason and level_status null)
 *   FCN_FIXTURE=no-mp …        newest reading has no per-observation measuring_point_height
 *   FCN_OWNER_PAGE=0 …        single fixture without the owner page (default: on)
 *   FCN_ASSETS=0 …            full fixture with nothing in the photo rail
 *
 * Fixture mode (BDMS-1633 proof harness, see src/test/fcn/README.md):
 *
 *   node_modules/.bin/vite-node scripts/render-fcn.ts --fixtures src/test/fcn/fixtures --out <dir>
 *
 * renders every frozen fixture through the public document component, twice
 * (<name>-72.pdf, <name>-150.pdf: the raster resolution each is compared at),
 * with the fixture's fixed `printedAt`, and writes <dir>/manifest.json.
 * `node scripts/fcn-diff.mjs <before> <after>` compares two such directories.
 *
 * Also runs under tsx (`npx tsx scripts/render-fcn.ts`). With no <out.pdf> the
 * PDF goes to /tmp/fcn-rulings/fcn-<photos|nophoto>-<stamp>.pdf — never into
 * the repo.
 *
 * Page-2 chart: FCN_HYDROGRAPH=<png> passes a real print-mode chart (captured
 * in a browser from the Hydrograph component, see /tmp/fcn-chart-harness/).
 * Without it the newest /tmp/fcn-rulings/hydrograph-print-*.png is used, and
 * the static scripts/fcn-fixtures/hydrograph.png only as the offline fallback.
 */

import { exec, spawnSync } from 'node:child_process'
import fs, { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { renderToBuffer } from '@react-pdf/renderer'
import { createElement } from 'react'
import type { IContact, IWell } from '@/interfaces/ocotillo'

// App modules load lazily (main): their import graph reads Vite's
// `import.meta.env`, which only vite-node provides. Under tsx / plain node the
// script re-runs itself through vite-node first (see main).
const loadApp = async () => ({
  ...(await import('../src/components/pdf/chemistry/wellQrCode')),
  ...(await import('../src/components/pdf/fieldCompilation')),
  // The page policy, to assert each fixture's page count (BDMS-1635).
  pagesFor: (await import('../src/components/pdf/fieldCompilation/FieldSheetDocument')).pagesFor,
  ...(await import('../src/components/pdf/OcotilloDocument')),
  ...(await import('../src/hooks/useWellCompilationData')),
})
type App = Awaited<ReturnType<typeof loadApp>>
let buildWeaverQrDataUrl: App['buildWeaverQrDataUrl']
let buildWellMapsQrDataUrl: App['buildWellMapsQrDataUrl']
let FieldSheetDocument: App['FieldSheetDocument']
let OcotilloDocument: App['OcotilloDocument']
let buildWellCompilationModel: App['buildWellCompilationModel']
let pagesFor: App['pagesFor']

const execAsync = promisify(exec)

// ─── Fixture — the mockup's WL-0217 sample (OcotilloMockups/field-notes-mockup.html)
//     so the render is directly comparable to the approved sheet. Fixture only:
//     none of these values live in the document component.
const GRAY_PHOTO =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAAEUlEQVR4nGO4dvMeHDHg5AAAVMcenYlCb5IAAAAASUVORK5CYII='

/** Offline / no-browser fallback only — not print-themed evidence. */
const HYDROGRAPH_FALLBACK = fileURLToPath(
  new URL('./fcn-fixtures/hydrograph.png', import.meta.url)
)
const RULINGS_DIR = '/tmp/fcn-rulings'

/**
 * Resolve a print-mode hydrograph PNG for the render harness.
 *
 * Staleness rule: accept FCN_HYDROGRAPH explicitly; otherwise refuse unless
 * the file is newer than every mtime under src/components/Hydrographs and
 * src/pages/ocotillo/thing/hydrographDatasource.ts (i.e., a capture made
 * after those components were last touched).  The offline fixture only
 * serves as a non-print fallback — never as print evidence.
 */
const resolveHydrographPath = async (): Promise<string> => {
  const envPath = process.env.FCN_HYDROGRAPH
  if (envPath) return envPath

  // Determine the newest mtime of components that change the chart output.
  const componentFiles = [
    '/Users/robbalch/workspace/repos/OcotilloUI/src/components/Hydrographs/Hydrograph.tsx',
    '/Users/robbalch/workspace/repos/OcotilloUI/src/pages/ocotillo/thing/hydrographDatasource.ts',
  ]
  let newestComponentMtime = 0
  for (const f of componentFiles) {
    try {
      const stat = await fs.stat(f)
      newestComponentMtime = Math.max(newestComponentMtime, stat.mtimeMs)
    } catch {
      // missing file — don't block, but note it.
    }
  }

  // Look for a capture newer than the component mtime.
  const captured = (
    await fs.readdir(RULINGS_DIR).catch(() => [] as string[])
  ).filter((f) => /^hydrograph-print-.*\.png$/.test(f))

  // Stat each candidate; keep only fresh ones.
  const fresh: Array<{ name: string }> = []
  for (const name of captured) {
    const fullPath = path.join(RULINGS_DIR, name)
    try {
      const stat = await fs.stat(fullPath)
      if (stat.mtimeMs >= newestComponentMtime) fresh.push({ name })
    } catch {
      // skip files that can't be read.
    }
  }

  // Sort fresh captures by name (newest last), pick the latest.
  const newest = [...fresh].sort((a, b) => a.name.localeCompare(b.name))?.pop()

  if (newest) {
    return path.join(RULINGS_DIR, newest.name)
  }

  // Stale capture exists — refuse to render with an old chart.
  const staleName = captured.length
    ? captured.sort()[captured.length - 1]
    : '(none)'
  const stalePath = path.join(RULINGS_DIR, staleName)
  throw new Error(
    `refusing stale hydrograph: ${staleName} ` +
      `(mtime before last component change). ` +
      `Pass FCN_HYDROGRAPH=<fresh.png> or delete stale captures. ` +
      `To capture: visit /ocotillo/well/pdf-preview/<well-id> in the browser, ` +
      `export the hydrograph PNG and place it in ${RULINGS_DIR}.`
  )
}

const stamp = () => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

const phone = (id: number, phone_type: string, phone_number: string) => ({
  id,
  created_at: new Date('2026-01-01T00:00:00Z'),
  release_status: 'public',
  contact_id: 1,
  phone_type,
  phone_number,
})

const makeContacts = (): IContact[] => [
  {
    id: 1,
    name: 'Dolores Baca',
    contact_type: 'Primary',
    created_at: new Date('2026-01-01T00:00:00Z'),
    release_status: 'public',
    role: 'Owner',
    phones: [
      phone(1, 'Primary', '5755550123'),
      phone(2, 'Mobile', '5755550187'),
    ],
    emails: [],
  } as unknown as IContact,
]

// Page-2 footer field staff (mockup: "Field staff Ethan Mamer · (575) 555-0148"
// + ethan.mamer@nmt.edu). Kept out of `contacts` on purpose: the mockup holds the
// well's Secondary Contact blank, so the technician must not become a contact.
const makeFieldStaff = (): IContact =>
  ({
    id: 2,
    name: 'Ethan Mamer',
    contact_type: 'Staff',
    created_at: new Date('2026-01-01T00:00:00Z'),
    release_status: 'public',
    role: 'Field Technician',
    phones: [phone(3, 'Mobile', '5755550148')],
    emails: [{ id: 1, email: 'ethan.mamer@nmt.edu' }],
  }) as unknown as IContact

const note = (id: number, note_type: string, content: string) => ({
  id,
  note_type,
  content,
  created_at: '2026-01-01T00:00:00Z',
})

const makeWell = (): IWell =>
  ({
    id: 217,
    name: 'WL-0217',
    thing_type: 'water-well',
    location_id: 217,
    created_at: '2018-04-17T00:00:00Z',
    release_status: 'public',
    alternate_ids: [
      {
        id: 10,
        created_at: '2026-01-01T00:00:00Z',
        release_status: 'public',
        alternate_id: 'Mesa Redonda Ranch Well 2',
        alternate_organization: 'NMBGMR',
        relation: 'same_as',
      },
      {
        id: 11,
        created_at: '2026-01-01T00:00:00Z',
        release_status: 'public',
        alternate_id: 'G-04218-POD1',
        alternate_organization: 'NMOSE',
        relation: 'OSEPOD',
      },
    ],
    current_location: {
      geometry: { type: 'Point', coordinates: [-102.59333, 34.30155, 2117.75] },
      properties: {
        utm_coordinates: { easting: 721486, northing: 3798214 },
        elevation: 6948,
        notes: [
          note(
            1,
            'General',
            'Well is inside a fenced enclosure 40 ft west of the stock tank: 6-in steel casing with locking cap, solar panel on the north side. Ranch dogs loose near the house; stay in the truck until someone comes out.'
          ),
          note(
            2,
            'Directions',
            'From Quemado, west on US-60 for 6.2 mi, left (south) on CR B-021. Continue 3.8 mi on graded dirt to the cattle guard, then right at the green ranch gate (chained, not locked). Two-track 0.6 mi to the windmill; high clearance after rain.'
          ),
        ],
      },
    },
    site_notes: [
      note(3, 'Site', 'Casing cap replaced 10/21; gate chain repaired.'),
    ],
    notes: [],
    measuring_notes: [],
    measuring_point_description:
      'Top of PVC sounding tube, north side of 6-in steel casing, notched. Previous MP was top of casing (2.45 ft) before the tube was installed 06/09/2022.',
    measuring_point_height: 2.1,
    measuring_point_height_unit: 'ft',
    well_depth: 312,
    well_depth_unit: 'ft',
  }) as unknown as IWell

const makeAssets = () =>
  [
    ['WL0217_1.jpg', 'well casing, MP notch'],
    ['WL0217_2.jpg', 'enclosure from gate'],
    ['WL0217_3.jpg', 'ranch gate on CR B-021'],
  ].map(([name, label], i) => ({
    id: 900 + i,
    name,
    label,
    mime_type: 'image/png',
    signed_url: GRAY_PHOTO,
  }))

// Depth below ground surface, oldest first (the mockup's hydrograph series).
// Every level status is carried by the row itself (lexicon `level_status`
// values) — there is no default: a null here prints as an empty cell.
const NA = 'Water level not affected'
const PUMPED = 'Site was pumped recently'
const SERIES: Array<[string, number, string | null]> = [
  ['2018-04-17', 37.9, NA],
  ['2018-10-23', 38.3, NA],
  ['2019-04-16', 37.6, NA],
  ['2019-10-22', 38.4, NA],
  ['2020-04-21', 38.1, NA],
  ['2020-10-20', 38.9, NA],
  ['2021-04-20', 38.5, NA],
  ['2021-10-19', 39.0, NA],
  ['2022-04-20', 38.6, NA],
  ['2022-10-19', 39.4, PUMPED],
  ['2023-04-18', 38.8, NA],
  ['2023-10-24', 39.3, NA],
  ['2024-04-16', 38.9, NA],
  ['2024-10-15', 39.6, NA],
  ['2025-04-22', 38.94, NA],
  ['2025-10-28', 39.71, PUMPED],
  ['2026-04-14', 39.18, NA],
  ['2026-10-21', 39.52, NA],
]

const FIXTURE = process.env.FCN_FIXTURE ?? 'single'

/**
 * Plain observations, oldest first — the full history the chart series and
 * the year span come from. FCN_FIXTURE=null-reason / no-mp blank the newest
 * reading's status / per-observation MP height.
 */
const makeObservations = () =>
  SERIES.map(([date, bgs, status], i) => {
    const newest = i === SERIES.length - 1
    return {
      id: 5000 + i,
      observation_datetime: `${date}T17:00:00Z`,
      value: bgs + 2.1,
      depth_to_water_bgs: bgs,
      measuring_point_height: newest && FIXTURE === 'no-mp' ? null : 2.1,
      groundwater_level_reason:
        newest && FIXTURE === 'null-reason' ? null : status,
      level_status: null,
      // only the two most recent readings carry a sample (method / staff lookups)
      sample_id: newest ? 102 : i === SERIES.length - 2 ? 101 : 1000 + i,
    }
  })

/**
 * The same readings as the API's details payload: one field event per visit,
 * newest first, each with a sample (method, staff contact) holding the
 * observation. The sheet's printed rows come from these via the adapter.
 */
const makeFieldEvents = () =>
  makeObservations()
    .map((observation, i) => {
      const newest = i === SERIES.length - 1
      const second = i === SERIES.length - 2
      return {
        id: 7000 + i,
        event_date: observation.observation_datetime,
        notes: null,
        field_activities: [
          {
            id: 8000 + i,
            notes: null,
            samples: [
              {
                id: observation.sample_id,
                sample_method: newest
                  ? 'Electric tape'
                  : second
                    ? 'Steel tape'
                    : null,
                // Full names, not initials (mockup: history Staff shows names).
                contact: newest
                  ? { name: 'Ethan Mamer' }
                  : second
                    ? { name: 'Jordan Tate' }
                    : null,
                notes: null,
                observations: [observation],
              },
            ],
          },
        ],
      }
    })
    .reverse()

/** Rows / chart series / year span exactly as the app derives them. */
const makeModel = (well: IWell) =>
  buildWellCompilationModel({
    well,
    fieldEvents: makeFieldEvents() as any,
    history: makeObservations() as any,
  })

const makeSensorDeployments = () => [
  {
    id: 1,
    sensor_id: 31,
    sensor_name: 'Level TROLL 400',
    sensor_type: 'Pressure Transducer',
    sensor_model: 'Level TROLL 400',
    serial_no: '812447',
    hanging_cable_length: 60,
    recording_interval: 12,
    recording_interval_units: 'hour',
    recording_interval_display: '12 hour',
    datetime_installed: '2022-06-09',
    datetime_removed: null,
    notes: 'Downloaded 10/21/2026; battery 88%',
  },
  {
    id: 2,
    sensor_id: 32,
    sensor_name: 'Barologger 5',
    sensor_type: 'Barometric Logger',
    sensor_model: 'Barologger 5',
    serial_no: '2094117',
    hanging_cable_length: 3,
    recording_interval: 12,
    recording_interval_units: 'hour',
    recording_interval_display: '12 hour',
    datetime_installed: '2022-06-09',
    datetime_removed: null,
    notes: '',
  },
]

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
  yearSpan?: string
  sampleMethodsBySampleId?: Record<number, string>
  staffBySampleId?: Record<number, string>
  fieldStaffContact?: IContact | null
  /** Repo-relative PNG path, or null for "Hydrograph unavailable". */
  hydrograph?: string | null
}
type FixtureOptions = {
  standalone: boolean
  includeOwnerPage: boolean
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

const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

/** The props the app passes for one well, from frozen data. */
const fixtureSheet = async (
  sheet: FixtureSheet,
  options: FixtureOptions,
  printedAt: Date,
  key?: number
) =>
  createElement(FieldSheetDocument, {
    key,
    well: sheet.well,
    contacts: sheet.contacts,
    assets: sheet.assets,
    observations: sheet.observations,
    sensorDeployments: sheet.sensorDeployments,
    yearSpan: sheet.yearSpan,
    sampleMethodsBySampleId: sheet.sampleMethodsBySampleId ?? {},
    staffBySampleId: sheet.staffBySampleId ?? {},
    fieldStaffContact: sheet.fieldStaffContact ?? undefined,
    hydrographImage: sheet.hydrograph
      ? `data:image/png;base64,${(await readFile(path.join(REPO_ROOT, sheet.hydrograph))).toString('base64')}`
      : null,
    qrDataUrl: (await buildWeaverQrDataUrl(sheet.well.name)) ?? undefined,
    mapsQrDataUrl: (await buildWellMapsQrDataUrl(sheet.well)) ?? null,
    standalone: options.standalone,
    includeOwnerPage: options.includeOwnerPage,
    includeConfidentialContacts: options.includeConfidentialContacts ?? true,
    printedAt,
  } as any)

const fixtureDocument = async (fixture: Fixture) => {
  const printedAt = new Date(fixture.printedAt)
  const sheets = fixture.batch ?? [fixture]
  const elements = await Promise.all(
    sheets.map((sheet, i) => fixtureSheet(sheet, fixture.options, printedAt, i))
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

async function renderFixtures(dir: string, out: string): Promise<void> {
  await fs.mkdir(out, { recursive: true })
  const names = (await fs.readdir(dir)).filter((f) => f.endsWith('.json')).sort()
  const manifest: Array<Record<string, unknown>> = []
  const wrongPageCounts: string[] = []
  for (const file of names) {
    const fixture = JSON.parse(await readFile(path.join(dir, file), 'utf8')) as Fixture
    const files: Record<string, number> = {}
    // Page contract: each well prints pagesFor(options) pages (single well
    // with owner = 2, without = 1, batch embed = 1 per well).
    const expectedPages =
      (fixture.batch ?? [fixture]).length * pagesFor(fixture.options).length
    // Two independent renders: each is rasterised at its own resolution, and
    // the pair doubles as a determinism check.
    for (const dpi of [72, 150]) {
      const buffer = await renderToBuffer((await fixtureDocument(fixture)) as any)
      const name = `${fixture.name}-${dpi}.pdf`
      await writeFile(path.join(out, name), buffer)
      files[name] = buffer.length
      const pages = (buffer.toString('latin1').match(/\/Type\s*\/Page(?!s)/g) ?? []).length
      if (pages !== expectedPages) wrongPageCounts.push(`${name}: ${pages} pages, expected ${expectedPages}`)
    }
    manifest.push({ name: fixture.name, description: fixture.description, printedAt: fixture.printedAt, options: fixture.options, pages: expectedPages, files })
    console.log(`fixture ${fixture.name}: ${Object.entries(files).map(([f, b]) => `${f} ${b} B`).join(', ')}`)
  }
  await writeFile(path.join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  console.log(`Rendered ${manifest.length} fixtures -> ${out}`)
  if (wrongPageCounts.length) {
    throw new Error(`page contract broken:\n  ${wrongPageCounts.join('\n  ')}`)
  }
  console.log('Page contract: every fixture prints pagesFor(options) pages per well')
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
    buildWeaverQrDataUrl,
    buildWellMapsQrDataUrl,
    FieldSheetDocument,
    OcotilloDocument,
    buildWellCompilationModel,
    pagesFor,
  } = await loadApp())

  const fixturesArg = argValue('--fixtures')
  if (fixturesArg) {
    await renderFixtures(fixturesArg, argValue('--out') ?? '/tmp/fcn-fixtures')
    return
  }

  const outArg = process.argv.slice(2).find((a) => !a.startsWith('--'))
  const outPath =
    outArg ??
    path.join(
      RULINGS_DIR,
      `fcn-${process.env.FCN_ASSETS === '0' ? 'nophoto' : 'photos'}-${stamp()}.pdf`
    )
  await fs.mkdir(path.dirname(outPath), { recursive: true })

  const hydrographPath = await resolveHydrographPath()
  const hydrograph = await readFile(hydrographPath)
    .then((buf) => `data:image/png;base64,${buf.toString('base64')}`)
    .catch(() => null)
  console.log(`hydrograph=${hydrograph ? hydrographPath : 'none'}`)

  // FCN_FIXTURE=empty renders a well with nothing on file (blank-rendering check).
  const sparse = FIXTURE === 'empty'
  const model = makeModel(makeWell())
  console.log(
    `fixture=${FIXTURE} yearSpan=${sparse ? '' : model.yearSpan} rows=${sparse ? 0 : model.rows.length}`
  )

  const doc = createElement(
    FieldSheetDocument,
    (sparse
      ? {
          well: {
            id: 1,
            name: 'WL-9999',
            alternate_ids: [],
            current_location: { properties: {} },
            site_notes: [],
            notes: [],
            measuring_notes: [],
          },
          contacts: [],
          assets: [],
          observations: [],
          sensorDeployments: [],
          hydrographImage: null,
          // Single-well surface: owner page on, as the callers pass it.
          includeOwnerPage: true,
        }
      : {
          well: makeWell(),
          contacts: makeContacts(),
          // FCN_ASSETS=0: full fixture with nothing in the photo rail.
          assets: process.env.FCN_ASSETS === '0' ? [] : makeAssets(),
          observations: model.rows,
          yearSpan: model.yearSpan,
          sensorDeployments: makeSensorDeployments(),
          hydrographImage: hydrograph,
          sampleMethodsBySampleId: { 101: 'Steel tape', 102: 'Electric tape' },
          qrDataUrl: (await buildWeaverQrDataUrl(makeWell().name)) ?? undefined,
          mapsQrDataUrl:
            (await buildWellMapsQrDataUrl(makeWell())) ?? undefined,
          fieldStaffContact: makeFieldStaff(),
          // Single-well preview/download: owner leave-behind on by default.
          includeOwnerPage: process.env.FCN_OWNER_PAGE !== '0',
        }) as any
  )

  // FCN_FIXTURE=batch mirrors well-batch-export.tsx: two wells, standalone={false},
  // inside one OcotilloDocument; batch passes staffBySampleId, not row staff.
  const batchWells = [makeWell(), { ...makeWell(), id: 218, name: 'WL-0218' }]
  // Page-2 Weaver QR per well, as well-batch-export.tsx builds it.
  const weaverQr: Record<string, string | undefined> = Object.fromEntries(
    await Promise.all(
      batchWells.map(
        async (w) =>
          [w.name, (await buildWeaverQrDataUrl(w.name)) ?? undefined] as const
      )
    )
  )
  const batchDoc = createElement(
    OcotilloDocument,
    { title: 'batch', subject: 'Batch Well Field Data Report' },
    ...batchWells.map((well) =>
      // The props well-batch-export.tsx passes for one well's bundle
      // (standalone={false} inside the parent document).
      createElement(FieldSheetDocument, {
        key: well.id,
        well,
        contacts: makeContacts(),
        assets: makeAssets(),
        observations: makeModel(well).rows,
        yearSpan: makeModel(well).yearSpan,
        sensorDeployments: makeSensorDeployments(),
        sampleMethodsBySampleId: { 101: 'Steel tape', 102: 'Electric tape' },
        staffBySampleId: { 101: 'JT', 102: 'MA' },
        hydrographImage: hydrograph,
        mapsQrDataUrl: null,
        qrDataUrl: weaverQr[well.name],
        standalone: false,
        // Batch: owner page off by default, switchable per the mockup.
        includeOwnerPage: process.env.FCN_OWNER_PAGE === '1',
        includeConfidentialContacts: true,
      } as any)
    )
  )

  // react-pdf v4 `renderToBuffer` returns a Node Buffer on the Node renderer.
  const buffer = await renderToBuffer(
    (FIXTURE === 'batch' ? batchDoc : doc) as any
  )

  await writeFile(outPath, buffer)

  console.log(`Wrote ${buffer.length} bytes -> ${outPath}`)

  // --png: 1:1 page images for visual comparison against the approved mockup.
  if (process.argv.includes('--png')) {
    const base = outPath.replace(/\.pdf$/i, '')
    // -sep "" turns the default `-N` suffix into `N`, so pages land as <out>-p1.png.
    // Clear rasters left by an earlier render of the same base: a stale -p3.png
    // made the printed page count disagree with pdfinfo.
    for (const stale of await fs.readdir(path.dirname(outPath))) {
      if (
        stale.startsWith(path.basename(base) + '-p') &&
        stale.endsWith('.png')
      ) {
        await fs.unlink(path.join(path.dirname(outPath), stale))
      }
    }
    await execAsync(`pdftoppm -png -r 96 -sep "" "${outPath}" "${base}-p"`)
    const pngs = (await fs.readdir(path.dirname(outPath)))
      .filter(
        (name) =>
          name.startsWith(path.basename(base) + '-p') && name.endsWith('.png')
      )
      .sort()
    console.log(`Rasterised ${pngs.length} page(s): ${pngs.join(', ')}`)
  }
}

// Awaited at top level: vite-node closes its module server once the entry
// module finishes evaluating, and main() loads the app modules lazily.
await main().catch((err) => {
  console.error('render-fcn: failed to write PDF')
  console.error(err)
  process.exit(1)
})
