# Field Compilation Notes — render fixtures and PDF diff gate

Fifteen frozen wells (`fixtures/*.json`) for the BDMS-1633 "no visual change" proof.
Each file is `{ name, description, printedAt, well, contacts, assets, observations,
sensorDeployments, options: { standalone, includeOwnerPage } }`, plus the optional
sheet inputs the app also passes (`yearSpan`, `sampleMethodsBySampleId`,
`staffBySampleId`, `fieldStaffContact`, `hydrograph`: a repo-relative PNG or null,
`options.includeConfidentialContacts`). `12-batch-three-mixed` holds its wells in
`batch: [...]`. `printedAt` is `2026-12-01T12:00:00.000Z` everywhere, so renders
repeat exactly. The data was frozen from the `scripts/render-fcn.ts` factories
(WL-0217 from the approved mockup); nothing here is imported at runtime.

```bash
# render all fixtures (each twice: <name>-72.pdf and <name>-150.pdf)
node_modules/.bin/vite-node scripts/render-fcn.ts --fixtures src/test/fcn/fixtures --out /tmp/fcn-after

# compare against a baseline render of the code before the change
npm run test:pdf-diff -- <baselineDir> /tmp/fcn-after
```

The diff rasterises every page with `pdftoppm -gray` at the file's dpi and requires
identical bytes, and compares `pdftotext -bbox-layout` word boxes at 0.01 pt. It never
hashes whole PDFs: `/CreationDate` and `/ID` change on every render by design.

Expected page counts: `06-batch-embed` 1, `12-batch-three-mixed` 3, every other fixture 2.
