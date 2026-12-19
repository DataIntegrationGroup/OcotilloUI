# Field Compilation Notes — render fixtures and PDF diff gate

Fifteen frozen wells (`fixtures/*.json`) cut across BDMS-1633/1634: twelve for the
BDMS-1633 "no visual change" proof plus the acoustic and removed-only fixtures (13–15)
that landed with the BDMS-1634 page-1 parity work.

Each file is `{ name, description, printedAt, well, contacts, assets, observations,
sensorDeployments, options: { standalone, includeOwnerPage } }`, plus the optional
sheet inputs the component also takes (`sampleMethodsBySampleId`, `hydrograph`: a
repo-relative PNG or null, `options.includeConfidentialContacts`).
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
`options.includeOwnerPage` is retained for continuity with the reference set but
is inert here: the BDMS-1634 component prints page 1 only and no owner page. The data was frozen
from the reference script's factories (WL-0217 from the approved mockup);
nothing here is imported at runtime.

```bash
# render all fixtures (each twice: <name>-72.pdf and <name>-150.pdf)
node_modules/.bin/vite-node scripts/render-fcn.ts --fixtures src/test/fcn/fixtures --out /tmp/fcn-after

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

Page contract (BDMS-1634): the parity packet prints **one page per sheet**, so a
fixture renders `sheets × 1` pages. `01`–`15` are one sheet = 1 page each;
`12-batch-three-mixed` is three wells = **3** pages. The owner leave-behind page
arrives with BDMS-1635. Fifteen fixtures × two dpi = 30 PDFs per run, recorded in
`manifest.json`.

The reference branch `field-compilation-notes` carries the same 15-fixture set;
fixtures 13–15 (acoustic settings, removed-only) were ported here with BDMS-1634.
