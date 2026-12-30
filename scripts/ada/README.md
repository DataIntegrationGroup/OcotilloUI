# ADA HTML-twin pipeline (PDF/UA-1 field compilation notes)

Renders the same Field Compilation Notes model as the shipping `FieldSheetDocument`
(`buildFieldSheetModel` + format helpers, BDMS-1635 owner-page contract incl. Footer A) but emits
**semantic HTML**, prints it with headless Chrome, and post-passes with pikepdf so every output is a
tagged PDF/UA-1 document at 100% tagging. Pure addition on top of BDMS-1635 J1–J4: no production
component imports the twin (BDMS-1636 owns the shipped wiring), and nothing in `src/` changes.

The two `scripts/reference/*.reference.ts` files are frozen reference-only copies of the pre-Forme Chrome twin; the single editable production HTML twin is `src/components/pdf/fieldCompilation/html/`.

Ported from reference branch `field-compilation-notes` @ `cc6d7014`/`08e78183`, adapted to the
current base: current model fields (`fieldStaffContact`, `yearSpan`), Footer A (no phone/staff
email/address; conditional `Measured by <name>` only), page-1 Measurement Notes ruled field, and
the BDMS-1635 page policy defaults.

## Files

| File | Role |
| --- | --- |
| `scripts/render-fcn-html.ts` | Render harness (fixture mode). Builds the model per fixture/batch sheet with the app's own `buildFieldSheetModel`, emits semantic HTML per the semantics contract (h1/h2, p+strong, real tables with caption/thead/th/tbody/td, `<img role="img" aria-label>` for photos/hydrograph/QR/logo, decorative rules as `aria-hidden`), prints via headless Chrome, post-passes, and gates every output on page count (`pagesFor` from `FieldSheetDocument`), ada-pdf-check PDF/UA-1 PASS @ 100.0% tagging, and pdftotext sanity (non-empty + sheet title). Writes `<out>/manifest.json`. |
| `scripts/reference/fcn-html-output.reference.ts` | Semantic-HTML output builders; layout mirrors `styles/sheet.ts` + `styles/owner.ts` in points (page 1 text matches `FieldSheetPage1`; page 2 matches current `OwnerPage` + Footer A). One `.sheet-page` div per page at 612×792 pt, `@page{size:letter;margin:0}`. |
| `scripts/reference/fcn-hydrograph.reference.ts` | Pure-TS port of the page-2 hydrograph chart (J2's `buildHydrographDatasource` + `buildFieldSheetHydrographOptions`, print-mode axis logic from `Hydrograph.tsx`), rendered via ECharts SSR (`renderToSVGString`) at 1110×456 px = the mockup's 555×228 pt chart box @2x, embedded as an accessible figure image. No network/clock/random: fixture runs pin `visitYear` to the fixture `printedAt` year. |
| `scripts/ada/pdfua_post.py` | Post-pass: wraps leftover depth-0 decorative paint ops in `/Artifact <</Type/Pagination>>`, relabels nonstandard struct types (e.g. Chrome's `/Strong` → `/P`), injects XMP with `dc:title` + `pdfuaid:part=1`. Idempotent. |

## Prerequisites

- Node deps already installed (`vite-node`; echarts ^5.6 is an existing dependency — no new npm deps).
- Google Chrome at `/Applications/Google Chrome.app`.
- Python for the post-pass + checker: `/Users/robbalch/workspace/tools/ada/venv/bin/python`
  (pikepdf) and `/Users/robbalch/workspace/tools/ada-pdf-check.py` (veraPDF 1.30.4).

## Commands

```sh
cd /Users/robbalch/workspace/repos/OcotilloUI-1635

# All 16 fixtures (gate runs inside the harness)
node_modules/.bin/vite-node scripts/render-fcn-html.ts \
  --fixtures src/test/fcn/fixtures --out /tmp/fcn-1635/ada

# Subset by name
node_modules/.bin/vite-node scripts/render-fcn-html.ts \
  --fixtures src/test/fcn/fixtures --out <outdir> \
  --names 01-full-contacts,04-no-coordinates,16-mockup-p2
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

`pagesFor` (`FieldSheetDocument.tsx`) decides pages per sheet: `includeOwnerPage` default **true**
(BDMS-1635 owner page ON on single-well and on batch, toggled off in the batch export dialog). Fixtures
06/07 (`includeOwnerPage:false`, toggle-off cases) expect 1; fixture 12 (3-sheet batch, toggle off)
expects 3; all owner-on fixtures incl. `16-mockup-p2` expect 2. The harness computes expected =
sheets × `pagesFor(...).length` and compares against pikepdf page counts.

## Status

Reference-branch verification (2026-12-16, before this port): all fixtures PDF/UA-1 PASS 106/106
rules at 100.0% tagging, fonts embedded, pdftotext sanity clean. This port re-verifies the same
gate on all 16 current-base fixtures (BDMS-1635 J5); run results live in the task evidence pack.

## Known gaps

1. **Production wiring not done** — nothing calls the twin yet; BDMS-1636 wires the shipped
   preview/download/batch path. Server-side headless print + post-pass (and resolving QR/hydrograph
   before print) is future work.
2. **Live mode omitted** — the reference harness's `--live` API path needs a running API and
   `useWellCompilationData`; it is not ported here (fixture-only pipeline per J5 scope).
3. Visual parity vs react-pdf is typographic only (font metrics differ); tight pixel gating would
   need a re-baseline against twin outputs.
