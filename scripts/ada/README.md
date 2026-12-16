# ADA HTML-twin pipeline (PDF/UA-1 field compilation notes)

Renders the same Field Compilation Notes model as the shipping `FieldSheetDocument`
(`buildFieldSheetModel` + format helpers) but emits **semantic HTML**, prints it with headless
Chrome, and post-passes with pikepdf so every output is a tagged PDF/UA-1 document at 100%
tagging. Pure addition: no existing React/PDF source component is used or modified.

## Files

| File | Role |
| --- | --- |
| `scripts/render-fcn-html.ts` | Render harness (fixtures + live mode). Builds the model, emits semantic HTML per the semantics contract (h1/h2, p+strong, real tables with caption/thead/th/tbody/td, `<img role="img" aria-label>` for photos/hydrograph/QR/logo, decorative rules as `aria-hidden`), prints via headless Chrome, post-passes, and gates every output on page count, ada-pdf-check PDF/UA-1 PASS @ 100% tagging, and pdftotext sanity. Writes `<out>/manifest.json`. |
| `scripts/fcn-html-output.ts` | Semantic-HTML output builders; layout mirrors `styles/sheet.ts` + `styles/owner.ts` in points. One `.sheet-page` div per page at 612×792 pt, `@page{size:letter;margin:0}`. |
| `scripts/fcn-hydrograph.ts` | Pure-TS port of the page-2 hydrograph chart (same data/axis logic as `Hydrograph.tsx printMode`), rendered via ECharts SSR (`renderToSVGString`) and embedded as an accessible figure image. |
| `scripts/ada/pdfua_post.py` | Post-pass: wraps leftover depth-0 decorative paint ops in `/Artifact <</Type/Pagination>>`, relabels nonstandard struct types (e.g. Chrome's `/Strong` → `/P`), injects XMP with `dc:title` + `pdfuaid:part=1`. Idempotent. |

## Prerequisites

- Node deps already installed (`vite-node`; echarts is an existing dependency — no new npm deps).
- Google Chrome at `/Applications/Google Chrome.app`.
- Python for the post-pass + checker: `/Users/robbalch/workspace/tools/ada/venv/bin/python`
  (pikepdf) and `/Users/robbalch/workspace/tools/ada-pdf-check.py` (veraPDF 1.30.4).
- Live mode only: a running API per `.env.development.local` (`--api <url>` overrides; default is
  `VITE_OCOTILLO_API_URL`).

## Commands

```sh
cd /Users/robbalch/workspace/repos/OcotilloUI

# All 15 fixtures (gate runs inside the harness)
node_modules/.bin/vite-node scripts/render-fcn-html.ts \
  --fixtures src/test/fcn/fixtures --out <outdir>

# Subset by name
node_modules/.bin/vite-node scripts/render-fcn-html.ts \
  --fixtures src/test/fcn/fixtures --out <outdir> \
  --names 01-full-contacts,04-no-coordinates,11-max-sensor-deployments,13-acoustic-full

# One live well from the running API
node_modules/.bin/vite-node scripts/render-fcn-html.ts --out <outdir> --live 7
```

Per output the harness runs (same shape it invokes internally):

```sh
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --disable-gpu \
  --no-pdf-header-footer --print-to-pdf=<name>.raw.pdf --virtual-time-budget=10000 file://<name>.html
/Users/robbalch/workspace/tools/ada/venv/bin/python scripts/ada/pdfua_post.py \
  <name>.raw.pdf <name>.pdf --title "<title>"
/Users/robbalch/workspace/tools/ada/venv/bin/python /Users/robbalch/workspace/tools/ada-pdf-check.py <name>.pdf
```

## Page contract

`pagesFor`: sheets × (field-sheet [+ owner page]). Fixtures 06 (`includeOwnerPage:false`) and 12
(3-sheet batch, `includeOwnerPage:false`) therefore expect 1 and 3 pages; every other fixture
carries `includeOwnerPage:true` → 2. The harness compares manifest `expectedPages` against actual
pdfinfo pages.

## Verified (2026-12-16, branch field-compilation-notes)

All 15 fixtures + live WELL-0007: PDF/UA-1 **PASS 106/106 rules**, tagging rate **100.0%** on every
output, all faces embedded (`pdffonts` emb=yes: Outfit/Public Sans subsets), pdftotext sanity clean.
Page counts: 06 = 1/1, 12 = 3/3, all owner-on fixtures 2/2, live 2/2. Live hydrograph renders as a
real chart (no "Hydrograph unavailable"). Full evidence:
`~/workspace/NMBG/tasks/in-review/field-compilation-notes/BDMS-1616/ada-render-2026-12-16/`.

## Known gaps

1. **Production wiring not done** — nothing calls the twin yet; `WellPDFActions` still renders
   react-pdf. Server-side headless print + post-pass (and resolving QR/hydrograph URLs before
   print) is future work.
2. **Live asset 500** — `GET /asset?thing_id=7` returns 500 in this environment, so live photos use
   placeholder branches; fixture runs exercise the real photo path.
3. Visual parity vs react-pdf is typographic only (font metrics differ); tight pixel gating would
   need a re-baseline against twin outputs.
