# Field Compilation Notes — render fixtures and PDF diff gate

Fifteen frozen wells (`fixtures/*.json`) cut across BDMS-1633/1634: twelve for the
BDMS-1633 "no visual change" proof plus the acoustic and removed-only fixtures (13–15)
that landed with the BDMS-1634 page-1 parity work. BDMS-1636 adds a dedicated
single-well download pair, `17-single-well-owner-on` and `18-single-well-owner-off`,
built from the same WL-0217 data and differing only in the owner toggle.

Each file is `{ name, description, printedAt, well, contacts, assets, observations,
sensorDeployments, options: { standalone, includeOwnerPage } }`, plus the optional
sheet inputs the component also takes (`sampleMethodsBySampleId`,
`sampleContactsBySampleId`, `fieldStaffContact`, `yearSpan`, QR overrides
`mapsQrDataUrl`/`qrDataUrl`, `hydrograph`: a repo-relative PNG or null,
`options.includeConfidentialContacts`). Both render harnesses build the QR data URLs and
the hydrograph datasource from the well/observations unless a fixture override is set, so
the QR links and owner-page chart are exercised in the rendered PDFs.
`12-batch-three-mixed` holds its wells in `batch: [...]`; `07-batch-single-well`
holds a `batch` array of exactly one well, so the single-well path is exercised
through the batch code (`fixture.batch ?? [fixture]`). (Fixture 07 keeps its
batch-single-well name until BDMS-1636; the reference branch's rename to
`07-single-download` is not ported here.)

`printedAt` is `2026-12-01T12:00:00.000Z` everywhere. BDMS-1634 adds a real
`printedAt` prop to the component (default: wall clock), and
`scripts/render-fcn.ts` passes `fixture.printedAt` through it — re-renders reproduce
exactly (the harness also keeps the `withFixedNow` clock stub for any other
wall-clock read).
`options.includeOwnerPage` selects the BDMS-1635 owner leave-behind page; fixtures 06, 07, and 12
keep it `false` as the batch toggle-off cases (the batch export now includes the owner page by
default). The data was frozen from the reference script's factories (WL-0217 from the approved mockup);
nothing here is imported at runtime.

```bash
# render all fixtures (each twice: <name>-72.pdf and <name>-150.pdf)
node_modules/.bin/vite-node scripts/render-fcn.ts --fixtures src/test/fcn/fixtures --out /tmp/fcn-after

# render the Forme twin (one PDF per fixture, <name>.pdf)
node_modules/.bin/vite-node scripts/render-fcn-forme.ts --fixtures src/test/fcn/fixtures --out /tmp/fcn-forme

# compare against a baseline render of the code before the change
npm run test:pdf-diff -- <baselineDir> /tmp/fcn-after
```

Verified locally with `@react-pdf/renderer` pinned by `package-lock.json`
(4.4.0 at this cut), Node 22, and Poppler 26.08.0 (`pdfinfo`, `pdftoppm`,
`pdftotext`). Render both directories from the same `npm ci` install and the
same Poppler build; the gate has no committed PDF baselines. `fcn-diff.mjs`
prints the Poppler versions to stderr and exits 2 with an environment error if
any of the three tools is missing. `manifest.json` records the renderer and
Node versions used for that run.

The diff rasterises every page with `pdftoppm -gray` at the file's dpi and requires
identical bytes, and compares `pdftotext -bbox-layout` word boxes at 0.01 pt. It never
hashes whole PDFs: `/CreationDate` and `/ID` change on every render by design.
`--text` compares extracted page text instead and prints only differing pages.

Page contract (BDMS-1635): a fixture renders `sheets × pagesFor({ standalone, includeOwnerPage }).length`
pages — two per sheet when the owner page is on (the default and the batch default), one per sheet
when toggled off. Fixtures 01–05, 08–11, 13–15, `16-mockup-p2`, and `17-single-well-owner-on` are
owner-on = 2 pages each; 06/07/18 (`includeOwnerPage:false`, toggle-off cases) = 1 page each;
`12-batch-three-mixed` (three wells, toggle off) = **3** pages. The harness computes expected page
counts from `pagesFor`; the count is recorded in `manifest.json` for each fixture × dpi run.

The reference branch `field-compilation-notes` carries the same 15-fixture set;
fixtures 13–15 (acoustic settings, removed-only) were ported here with BDMS-1634.
