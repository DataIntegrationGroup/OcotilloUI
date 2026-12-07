/**
 * Field Compilation Notes — the field-notes mockup (OcotilloMockups repo,
 * `field-notes-mockup.html`) is the source of truth for type, spacing and
 * colour; this file is its react-pdf translation. Everything is in points
 * against a 612 x 792 page, so the numbers map 1:1 to the mockup's CSS px.
 */
import { Font } from '@react-pdf/renderer'
import { PDF_FONT, PDF_FONT_BOLD, PDF_FONT_HEADING_BOLD } from '../../fonts'

// Never hyphenate: the built-in callback splits words, and the sheet's ruled
// fields have no room for broken labels.
Font.registerHyphenationCallback((word) => [word])

// Mockup custom properties (`--ink`, `--band`, ...), resolved to hex because
// react-pdf cannot read CSS variables.
export const FCN_TOKENS = {
  ink: '#0f172a', // --ink
  onband: '#ffffff', // --on-band
  band: '#143d5b', // --band
  head: '#143d5b', // --head
  headrule: '#0f5786', // --head-rule
  // --fn-rule = color-mix(--foreground #0f172a 52%, --paper): 3.6:1 on white
  // (Liz 2026-11-30 read the old #d6d3d1 divider as missing rules; 52% now
  // carries the table alone, so every cell fill is gone and rows are white).
  rule: '#828690',
  amber: '#f2e9d2', // --amber
  write: '#eeeff0', // --write
  muted: '#64748b', // --muted
  accent: '#0f5786', // --accent
  frame: '#d9dadd', // --frame
  brand50: '#eff8fd', // --brand-50
  destructive: '#dc2626', // --destructive
  paper: '#ffffff', // --paper
} as const

// Embedded fonts (../fonts.ts). Bold is a weight on the same family, so it is
// spread as `{ fontFamily, fontWeight: 700 }` — a family name alone would make
// react-pdf synthesise a face instead of selecting the 700 one.
export const FONT = PDF_FONT
export const FONT_BOLD = PDF_FONT_BOLD
/** Sheet titles and the chart heading (mockup --font-heading: Outfit). */
export const FONT_HEADING_BOLD = PDF_FONT_HEADING_BOLD

// Page geometry (pt)
export const PAGE_MARGIN = 28
export const CONTENT_WIDTH = 612 - 2 * PAGE_MARGIN // 556
export const TOP_COL_GAP = 10
// Mockup `.fn-top` is `minmax(0,1fr) 104pt`: the main column takes the rest of
// the content width and the photo rail is a fixed 104pt track.
export const TOP_PHOTOS_WIDTH = 104
export const TOP_MAIN_WIDTH = CONTENT_WIDTH - TOP_COL_GAP - TOP_PHOTOS_WIDTH // 442

export const RULE_PITCH = 12
/** Mockup rules are .75 pt throughout (grids, separators, write lines). */
export const RULE_W = 0.75
/**
 * Grid row pitches, whole device pixels at 300 dpi (0.24 pt) so every
 * separator lands on the same sub-pixel phase and rasterises identically:
 * `.mgrid` rows (mockup 15.75 pt) = 66 px, readings rows = 61 px.
 */
export const MGRID_ROW = 18
export const READING_ROW = 15
/**
 * Table body cells: a 9.12 pt line (38 px) and 2.385 pt padding, so a cell of
 * n lines plus its .75 pt separator is 9.12n + 5.52 pt — whole pixels for any
 * n. One-line rows are READING_ROW (61 px). Mockup: 7.5 pt / 1.2, 2.5 pt pad.
 */
export const TBL_LINE = 9.12
export const TBL_PAD = (READING_ROW - RULE_W - TBL_LINE) / 2
/** Page-2 chart card (mockup `.hyd` viewBox 555x214). */
export const HYD_HEIGHT = 228
export const RULED_LABEL_WIDTH = 74

// Shared type scale: body/label 8.5, table cells 7.5, table headers 7.
export const BODY = 8.5
export const CELL = 7.5
export const TH = 7
