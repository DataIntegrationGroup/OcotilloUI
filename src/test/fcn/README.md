# Field Compilation Notes — render fixtures and PDF diff gate

Twelve frozen wells (`fixtures/*.json`) for the BDMS-1633 "no visual change" proof,
cut at BDMS-1633a against staging's legacy `FieldCompilationNotesPdf` component.

Each file is `{ name, description, printedAt, well, contacts, assets, observations,
sensorDeployments, options: { standalone, includeOwnerPage } }`, plus the optional
sheet inputs the component also takes (`sampleMethodsBySampleId`, `hydrograph`: a
repo-relative PNG or null, `options.includeConfidentialContacts`).
`12-batch-three-mixed` holds its wells in `batch: [...]`; `07-batch-single-well`
holds a `batch` array of exactly one well, so the single-well path is exercised
through the batch code (`fixture.batch ?? [fixture]`).

`printedAt` is `2026-12-01T12:00:00.000Z` everywhere. The component derives its
printed date from `new Date()` internally and has **no `printedAt` prop** at this
cut (that prop arrives with BDMS-1634), so `scripts/render-fcn.ts` wraps every
render in `withFixedNow(fixture.printedAt, …)` and re-renders reproduce exactly.
`options.includeOwnerPage` is retained for continuity with the reference set but
is inert here: the legacy component prints no owner page. The data was frozen
from the reference script's factories (WL-0217 from the approved mockup);
nothing here is imported at runtime.

```bash
# render all fixtures (each twice: <name>-72.pdf and <name>-150.pdf)
node_modules/.bin/vite-node scripts/render-fcn.ts --fixtures src/test/fcn/fixtures --out /tmp/fcn-after

# compare against a baseline render of the code before the change
npm run test:pdf-diff -- <baselineDir> /tmp/fcn-after
```

Recorded environment: `@react-pdf/renderer` is pinned by `package-lock.json`
(4.4.0 at this cut), with Node 22 and Poppler 26.08.0 (`pdfinfo`, `pdftoppm`,
`pdftotext`). Render both directories from the same `npm ci` install and the
same Poppler build; the gate has no committed PDF baselines. `fcn-diff.mjs`
prints the Poppler versions to stderr and exits 2 with an environment error if
any of the three tools is missing. `manifest.json` records the renderer and
Node versions used for that run.

The diff rasterises every page with `pdftoppm -gray` at the file's dpi and requires
identical bytes, and compares `pdftotext -bbox-layout` word boxes at 0.01 pt. It never
hashes whole PDFs: `/CreationDate` and `/ID` change on every render by design.
`--text` compares extracted page text instead and prints only differing pages.

Page contract: the legacy packet always prints **four pages per sheet**, so a
fixture renders `sheets × 4` pages. `01`–`11` (including `07-batch-single-well`)
are one sheet = 4 pages each; `12-batch-three-mixed` is three wells = **12** pages.
Twelve fixtures × two dpi = 24 PDFs per run, recorded in `manifest.json`.

The reference branch `field-compilation-notes` holds the 15-fixture set (including
the acoustic and removed-only wells, 13–15) until BDMS-1634.
