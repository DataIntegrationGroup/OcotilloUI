#!/usr/bin/env node
/**
 * Field Compilation Notes proof gate (BDMS-1633; J4 flags BDMS-1635): compare
 * two render directories written by `scripts/render-fcn.ts --fixtures … --out <dir>`.
 *
 *   node scripts/fcn-diff.mjs <beforeDir> <afterDir>     (npm run test:pdf-diff -- …)
 *
 * For every <fixture>-<dpi>.pdf in <beforeDir>:
 *   - any <fixture>-<dpi>.pdf present only in <afterDir> fails as EXTRA;
 *   - page count must match (pdfinfo);
 *   - raster: each page through `pdftoppm -r <dpi> -gray` (PGM), byte-identical;
 *   - geometry: `pdftotext -bbox-layout` word boxes, same words in the same
 *     order, every coordinate within 0.01 pt.
 * Never hashes whole PDFs: react-pdf writes a fresh /CreationDate and /ID on
 * every render. Exits non-zero on any difference. Needs poppler only
 * (pdfinfo, pdftoppm, pdftotext); /opt/homebrew/bin is searched after PATH.
 *
 * J4 flags (BDMS-1635): --only <fixture> filters by basename substring;
 * --page <n> compares page n only; --report turns raster/word deltas into a
 * summary report and exits 0 on normal cross-renderer differences (Chrome vs
 * react-pdf), still failing on missing files and page-count errors.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const TOLERANCE_PT = 0.01
const env = { ...process.env, PATH: `${process.env.PATH ?? ''}:/opt/homebrew/bin:/usr/local/bin` }
const run = (cmd, args, encoding = 'utf8') =>
  execFileSync(cmd, args, { env, encoding, maxBuffer: 256 * 1024 * 1024 })

const args = process.argv.slice(2)
const textMode = args[0] === '--text'
if (textMode) args.shift()
// J4 flags: consume --only/--page/--report wherever they sit before positional args.
const takeFlag = (flag) => {
  const i = args.indexOf(flag)
  if (i < 0) return undefined
  const value = args[i + 1]
  args.splice(i, 2)
  return value
}
const onlyFixture = takeFlag('--only')
const pageFlag = takeFlag('--page')
const reportIdx = args.indexOf('--report')
const reportMode = reportIdx >= 0
if (reportMode) args.splice(reportIdx, 1)
const requestedPage = pageFlag === undefined ? null : Number(pageFlag)
if (requestedPage !== null && (!Number.isInteger(requestedPage) || requestedPage < 1)) {
  console.error(`fcn-diff: --page needs a positive integer (got ${pageFlag})`)
  process.exit(2)
}
const [beforeDir, afterDir] = args
if (!beforeDir || !afterDir) {
  console.error(
    'usage: node scripts/fcn-diff.mjs [--text] [--only <fixture>] [--page <n>] [--report] <beforeDir> <afterDir>'
  )
  process.exit(2)
}

// Fail as an environment error, not a stack trace, when Poppler is absent.
// Versions go to stderr so `--text` can still be piped and expected to be
// empty on a clean comparison.
const POPPLER_TOOLS = ['pdfinfo', 'pdftoppm', 'pdftotext']
for (const tool of POPPLER_TOOLS) {
  const probe = spawnSync(tool, ['-v'], { env, encoding: 'utf8' })
  if (probe.error || probe.status !== 0) {
    const reason =
      probe.error?.code === 'ENOENT'
        ? 'not found on PATH'
        : `failed to run (status ${probe.status ?? 'none'})`
    console.error(`fcn-diff: ${tool} is ${reason}.`)
    console.error('Install Poppler and ensure pdfinfo, pdftoppm, and pdftotext are on PATH.')
    process.exit(2)
  }
  const version = `${probe.stdout}\n${probe.stderr}`
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean)
  console.error(`fcn-diff: ${version ?? `${tool} (version unavailable)`}`)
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

// --only <fixture>: keep only basenames containing that stem, so unrelated
// fixtures never surface as EXTRA/MISSING (BDMS-1635 J4).
const matchesOnly = (f) => !onlyFixture || f.includes(onlyFixture)
const pdfs = readdirSync(beforeDir)
  .filter((f) => /-(\d+)\.pdf$/.test(f) && matchesOnly(f))
  .sort()
if (pdfs.length === 0) {
  console.error(
    `no <fixture>-<dpi>.pdf files in ${beforeDir}` +
      (onlyFixture ? ` matching --only ${onlyFixture}` : '')
  )
  process.exit(2)
}
const beforeSet = new Set(pdfs)
const afterOnly = readdirSync(afterDir)
  .filter((f) => /-(\d+)\.pdf$/.test(f) && matchesOnly(f) && !beforeSet.has(f))
  .sort()
/** Pages to compare: all, or just the --page selection (missing page ⇒ error). */
const pagesToCompare = (total) => {
  if (requestedPage === null) return Array.from({ length: total }, (_, i) => i + 1)
  return [requestedPage]
}

if (textMode) {
  // --text mode: compare extracted page text instead of pixels. Same file
  // set and same failure rules; prints only the pages that differ, in a
  // stable `=== <file> p<page>/<total>` + `diff -U1` shape (file-header pair
  // dropped, one line of context).
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'fcn-text-'))
  let failures = 0
  try {
    for (const file of afterOnly) {
      console.log(`=== ${file}`)
      console.log('EXTRA in after-dir')
      failures++
    }
    for (const file of pdfs) {
      const before = path.join(beforeDir, file)
      const after = path.join(afterDir, file)
      if (!existsSync(after)) {
        console.log(`=== ${file}`)
        console.log('MISSING in after-dir')
        failures++
        continue
      }
      const pagesBefore = pageCount(before)
      const pagesAfter = pageCount(after)
      if (pagesBefore !== pagesAfter) {
        console.log(`=== ${file}`)
        console.log(`PAGE COUNT ${pagesBefore}→${pagesAfter}`)
        failures++
        continue
      }
      const pageText = (pdf, page) => {
        const text = run('pdftotext', ['-layout', '-f', String(page), '-l', String(page), pdf, '-'])
          .split('\n')
          .map((line) => line.replace(/\s+$/, ''))
          .join('\n')
        return text.endsWith('\n') ? text : text + '\n'
      }
      if (requestedPage !== null && requestedPage > pagesBefore) {
        console.log(`=== ${file}`)
        console.log(`PAGE COUNT ${pagesBefore} (< requested page ${requestedPage})`)
        failures++
        continue
      }
      for (const page of pagesToCompare(pagesBefore)) {
        const fa = path.join(tmp, 'a.txt')
        const fb = path.join(tmp, 'b.txt')
        writeFileSync(fa, pageText(before, page))
        writeFileSync(fb, pageText(after, page))
        let out = ''
        try {
          out = run('diff', ['-U1', fa, fb])
        } catch (err) {
          if (err.status !== 1) throw err // diff exit 1 = files differ; anything else is an error
          out = err.stdout ?? ''
        }
        const body = out
          .split('\n')
          .filter((line) => !line.startsWith('--- ') && !line.startsWith('+++ '))
          .join('\n')
          .replace(/\n+$/, '')
        if (body.trim() !== '') {
          console.log(`=== ${file} p${page}/${pagesBefore}`)
          console.log(body)
          failures++
        }
      }
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
  process.exit(failures ? 1 : 0)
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
  if (requestedPage !== null && requestedPage > pagesBefore) {
    rows.push([file, `p--`, `MISSING page ${requestedPage} (of ${pagesBefore})`, '', ''])
    failures++
    continue
  }
  for (const page of pagesToCompare(pagesBefore)) {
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

for (const file of afterOnly) {
  rows.push([file, '-', 'EXTRA in after', '', ''])
  failures++
}

const widths = [0, 1, 2, 3].map((c) => Math.max(...rows.map((r) => String(r[c]).length)))
for (const r of rows) {
  console.log(r.map((cell, c) => (c < 4 ? String(cell).padEnd(widths[c]) : cell)).join('  '))
}
// Strict mode (default): any diff fails. Report mode: only setup errors
// (missing files, page-count disagreements, missing requested page) fail;
// normal cross-renderer differences print as a summary and exit 0.
const hardFailures =
  rows.filter((r) => /MISSING|PAGE COUNT/.test(r[2])).length + afterOnly.length
if (reportMode) {
  console.log(
    `\nREPORT ${hardFailures || failures ? 'WARN' : 'OK'}: ${pdfs.length} file(s), ${rows.length} page comparison(s); ${failures} raster/geometry diff line(s), ${hardFailures} setup error(s)`
  )
  process.exit(hardFailures ? 1 : 0)
}
if (failures) {
  console.log(`\nFAIL: ${failures} page comparison(s) differ (${pdfs.length} files)`)
  process.exit(1)
}
console.log(
  `\nPASS: ${pdfs.length} files, ${rows.length} pages, 0 differing pixels, 0 deltas > ${TOLERANCE_PT} pt`
)
process.exit(0)
