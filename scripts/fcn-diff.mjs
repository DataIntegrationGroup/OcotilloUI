#!/usr/bin/env node
/**
 * Field Compilation Notes proof gate (BDMS-1633): compare two render
 * directories written by `scripts/render-fcn.ts --fixtures … --out <dir>`.
 *
 *   node scripts/fcn-diff.mjs <beforeDir> <afterDir>     (npm run test:pdf-diff -- …)
 *
 * For every <fixture>-<dpi>.pdf in <beforeDir>:
 *   - page count must match (pdfinfo);
 *   - raster: each page through `pdftoppm -r <dpi> -gray` (PGM), byte-identical;
 *   - geometry: `pdftotext -bbox-layout` word boxes, same words in the same
 *     order, every coordinate within 0.01 pt.
 * Never hashes whole PDFs: react-pdf writes a fresh /CreationDate and /ID on
 * every render. Exits non-zero on any difference. Needs poppler only
 * (pdfinfo, pdftoppm, pdftotext); /opt/homebrew/bin is searched after PATH.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'

const TOLERANCE_PT = 0.01
const env = { ...process.env, PATH: `${process.env.PATH ?? ''}:/opt/homebrew/bin:/usr/local/bin` }
const run = (cmd, args, encoding = 'utf8') =>
  execFileSync(cmd, args, { env, encoding, maxBuffer: 256 * 1024 * 1024 })

const [beforeDir, afterDir] = process.argv.slice(2)
if (!beforeDir || !afterDir) {
  console.error('usage: node scripts/fcn-diff.mjs <beforeDir> <afterDir>')
  process.exit(2)
}

const pageCount = (pdf) => Number(/^Pages:\s+(\d+)/m.exec(run('pdfinfo', [pdf]))?.[1] ?? 0)

const raster = (pdf, dpi, page) =>
  run('pdftoppm', ['-r', String(dpi), '-gray', '-f', String(page), '-l', String(page), pdf], 'buffer')

/** Word boxes on one page, in reading order: [text, xMin, yMin, xMax, yMax]. */
const words = (pdf, page) => {
  const html = run('pdftotext', ['-bbox-layout', '-f', String(page), '-l', String(page), pdf, '-'])
  const out = []
  const re = /<word xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)">([^<]*)<\/word>/g
  for (let m = re.exec(html); m; m = re.exec(html)) {
    out.push([m[5], Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])])
  }
  return out
}

/** Differing raster bytes (PGM body; the headers carry only size). */
const rasterDiff = (a, b) => {
  if (a.length !== b.length) return Math.max(a.length, b.length)
  let n = 0
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++
  return n
}

/** Coordinate deltas above tolerance, plus words that differ in text or count. */
const geometryDiff = (a, b) => {
  let deltas = 0
  let maxDelta = 0
  const textMismatch = a.length !== b.length || a.some((w, i) => w[0] !== b[i]?.[0])
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    for (let k = 1; k <= 4; k++) {
      const d = Math.abs(a[i][k] - b[i][k])
      maxDelta = Math.max(maxDelta, d)
      if (d > TOLERANCE_PT) deltas++
    }
  }
  return { deltas, maxDelta, textMismatch, words: a.length }
}

const pdfs = readdirSync(beforeDir).filter((f) => /-(\d+)\.pdf$/.test(f)).sort()
if (pdfs.length === 0) {
  console.error(`no <fixture>-<dpi>.pdf files in ${beforeDir}`)
  process.exit(2)
}

let failures = 0
const rows = []
for (const file of pdfs) {
  const dpi = Number(/-(\d+)\.pdf$/.exec(file)[1])
  const before = path.join(beforeDir, file)
  const after = path.join(afterDir, file)
  if (!existsSync(after)) {
    rows.push([file, '-', 'MISSING in after', '', ''])
    failures++
    continue
  }
  const pagesBefore = pageCount(before)
  const pagesAfter = pageCount(after)
  if (pagesBefore !== pagesAfter) {
    rows.push([file, `${pagesBefore}→${pagesAfter}`, 'PAGE COUNT', '', ''])
    failures++
    continue
  }
  for (let page = 1; page <= pagesBefore; page++) {
    const px = rasterDiff(raster(before, dpi, page), raster(after, dpi, page))
    const g = geometryDiff(words(before, page), words(after, page))
    const bad = px > 0 || g.deltas > 0 || g.textMismatch
    if (bad) failures++
    rows.push([
      file,
      `p${page}/${pagesBefore}`,
      bad ? 'DIFF' : 'ok',
      `px ${px}`,
      `words ${g.words}${g.textMismatch ? ' TEXT≠' : ''} · Δ>${TOLERANCE_PT}pt ${g.deltas} · maxΔ ${g.maxDelta.toFixed(3)}`,
    ])
  }
}

const widths = [0, 1, 2, 3].map((c) => Math.max(...rows.map((r) => String(r[c]).length)))
for (const r of rows) {
  console.log(r.map((cell, c) => (c < 4 ? String(cell).padEnd(widths[c]) : cell)).join('  '))
}
console.log(
  failures
    ? `\nFAIL: ${failures} page comparison(s) differ (${pdfs.length} files)`
    : `\nPASS: ${pdfs.length} files, ${rows.length} pages, 0 differing pixels, 0 deltas > ${TOLERANCE_PT} pt`
)
process.exit(failures ? 1 : 0)
