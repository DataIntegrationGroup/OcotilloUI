/**
 * Field Compilation Notes — the field-notes mockup (OcotilloMockups repo,
 * `field-notes-mockup.html`) is the source of truth for type, spacing and
 * colour; this file is its react-pdf translation. Everything is in points
 * against a 612 x 792 page, so the numbers map 1:1 to the mockup's CSS px.
 */
import { Font, StyleSheet } from '@react-pdf/renderer'
import { PDF_FONT, PDF_FONT_BOLD, PDF_FONT_HEADING_BOLD } from '../fonts'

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
const TOP_COL_GAP = 10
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
const BODY = 8.5
const CELL = 7.5
const TH = 7

export const fcnStyles = StyleSheet.create({
  // ---- sheets ---------------------------------------------------------------
  page: {
    padding: PAGE_MARGIN,
    backgroundColor: FCN_TOKENS.paper,
    fontFamily: FONT,
    fontSize: BODY,
    lineHeight: 1.25,
    color: FCN_TOKENS.ink,
    flexDirection: 'column',
  },
  /** Page-1 wrapper: one field sheet (Mockup `.p1{gap:4pt}`). */
  p1Block: { marginBottom: 4 },
  // Chromium snaps the 4 pt `.p1` gap after each table's closing .75 pt rule;
  // these land the next band on the mockup's y (±0.5 pt). Ruling 1634-P2.
  lmBlock: { marginBottom: 4.85 },
  ieBlock: { marginBottom: 4.25 },
  /** Page-2 wrapper: the owner leave-behind. */
  p2Block: { marginBottom: 10 },

  // ---- shared label/value ---------------------------------------------------
  kv: { flexDirection: 'row', minHeight: 11 },
  k: { ...FONT_BOLD, marginRight: 3 },
  v: { flex: 1 },

  // ---- .hdr1 ----------------------------------------------------------------
  hdr1: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    borderBottomWidth: 2,
    borderBottomColor: FCN_TOKENS.ink,
    paddingBottom: 3,
  },
  hdr1Title: { ...FONT_HEADING_BOLD, fontSize: 15, letterSpacing: -0.15, lineHeight: 1.1 },
  hdr1Date: { fontSize: BODY, color: FCN_TOKENS.muted, paddingBottom: 1.5 },

  // ---- .top / .fn-main / .photos --------------------------------------------
  top: { flexDirection: 'row' },
  // Mockup `.top .fn-main{gap:4pt}` — the rhythm belongs to the column, not to items.
  fnMain: { width: TOP_MAIN_WIDTH, marginRight: TOP_COL_GAP, flexDirection: 'column', gap: 4 },
  // No assets on file: no photo rail, so the column takes the whole content
  // width instead of leaving an empty 104 pt track (Rob, 2026-11-28).
  fnMainWide: { width: CONTENT_WIDTH, flexDirection: 'column', gap: 4 },
  // Mockup `.rf-pair`: two ruled fields side by side, 8 pt gutter.
  rfPair: { flexDirection: 'row' },
  rfPairCellLeft: { flex: 1, paddingRight: 4 },
  rfPairCellRight: { flex: 1, paddingLeft: 4 },

  ident: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingBottom: 3,
    borderBottomWidth: RULE_W,
    borderBottomColor: FCN_TOKENS.rule,
  },
  // Mockup `.ident-grid`: 3 equal tracks, 8 pt column gap, 2 pt row gap.
  identGrid: { flex: 1, flexDirection: 'column' },
  identRow: { flexDirection: 'row' },
  identCol: { flex: 1 },
  identColGap: { marginRight: 8 },
  // `.span2`: two tracks + the 8 pt gap — basis 8 absorbs the gap so the
  // 1:2 grow split lands on the track edges.
  identSpan2: { flexGrow: 2, flexShrink: 1, flexBasis: 8 },
  identRowGap: { marginBottom: 2 },
  // Mockup `.idqr`: 52 pt square, right of the grid (8 pt gutter).
  idqr: { width: 52, height: 52, marginLeft: 8 },

  contacts: {
    flexDirection: 'row',
    paddingBottom: 3,
    borderBottomWidth: RULE_W,
    borderBottomColor: FCN_TOKENS.rule,
  },
  // Mockup `.contacts .ct{gap:1pt}`.
  card: { flex: 1, flexDirection: 'column', gap: 1 },
  cardGap: { marginRight: 8 },
  cardHead: {
    ...FONT_BOLD,
    fontSize: 7,
    letterSpacing: 0.56,
    textTransform: 'uppercase',
    color: FCN_TOKENS.muted,
    marginBottom: 1,
  },

  ruledField: { flexDirection: 'row', alignItems: 'flex-start' },
  ruledLabel: {
    width: RULED_LABEL_WIDTH,
    ...FONT_BOLD,
    fontSize: BODY,
    lineHeight: RULE_PITCH / BODY,
  },
  // Ruled text areas: 12 pt pitch, text aligned to the rules.
  ruledArea: { flex: 1, position: 'relative', overflow: 'hidden' },
  // `.rule-area.boxed.plain`: .75 pt box, 1.5 pt radius, 3 pt side padding.
  ruledBoxed: {
    borderWidth: RULE_W,
    borderColor: FCN_TOKENS.rule,
    borderRadius: 1.5,
    paddingHorizontal: 3,
  },
  ruledText: { fontSize: BODY, lineHeight: RULE_PITCH / BODY },
  ruledLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 0.5,
    backgroundColor: FCN_TOKENS.rule,
  },

  // Mockup `.photos{gap:4pt}` / `.photo{gap:2pt}`.
  // paddingBottom: Chromium lays the photo rail out taller than react-pdf
  // (0.75 pt snapping per caption plus the stack caption's line box); the rail
  // sets where Last Measurements starts, so this lands that band on the
  // mockup's y (347.25). Ruling 1634-P1.
  photos: {
    width: TOP_PHOTOS_WIDTH,
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: 4,
    paddingBottom: 2.82,
  },
  photo: { flexDirection: 'column', alignItems: 'flex-start', gap: 2 },
  photoFrame: {
    width: 104,
    height: 78,
    borderWidth: 0.5,
    borderColor: FCN_TOKENS.frame,
    backgroundColor: FCN_TOKENS.frame,
    overflow: 'hidden',
  },
  photoImage: { width: 104, height: 78, objectFit: 'cover' },
  capCol: { width: 104, flexDirection: 'column' },
  cap: { fontSize: 7, lineHeight: 1.3, color: FCN_TOKENS.muted },
  capName: { ...FONT_BOLD, fontSize: 7, lineHeight: 1.3, color: FCN_TOKENS.ink },
  stackcap: { fontSize: 7, color: FCN_TOKENS.muted, marginTop: 1 },

  // ---- .sect / .band / .tbl -------------------------------------------------
  sect: { flexDirection: 'column' },
  band: {
    backgroundColor: FCN_TOKENS.band,
    color: FCN_TOKENS.onband,
    ...FONT_BOLD,
    fontSize: 8,
    letterSpacing: 0.96,
    textTransform: 'uppercase',
    // Mockup `.band{padding:2pt 5pt}` on the body's 1.25 line: a 14 pt bar.
    lineHeight: 1.25,
    paddingVertical: 2,
    paddingHorizontal: 5,
  },
  preVisitBand: { backgroundColor: FCN_TOKENS.amber },
  tbl: {
    flexDirection: 'column',
    borderLeftWidth: RULE_W,
    borderLeftColor: FCN_TOKENS.rule,
    borderTopWidth: RULE_W,
    borderTopColor: FCN_TOKENS.rule,
  },
  tblRow: { flexDirection: 'row' },
  td: {
    flex: 1,
    minHeight: 13,
    paddingVertical: TBL_PAD,
    paddingHorizontal: 4,
    borderRightWidth: RULE_W,
    borderRightColor: FCN_TOKENS.rule,
    borderBottomWidth: RULE_W,
    borderBottomColor: FCN_TOKENS.rule,
  },
  tdText: { fontSize: CELL, lineHeight: TBL_LINE / CELL },
  // Mockup `.tbl.lm .td{padding:3pt 4pt}` on the table's 1.2 line (9 pt):
  // Last Measurements rows only; page 2's readings rows keep TBL_PAD.
  lmTd: { paddingVertical: 3 },
  lmTdText: { lineHeight: 9 / CELL },
  th: {
    flex: 1,
    minHeight: 13,
    paddingVertical: 2,
    paddingHorizontal: 4,
    backgroundColor: FCN_TOKENS.head,
    borderRightWidth: RULE_W,
    borderRightColor: FCN_TOKENS.headrule,
    borderBottomWidth: RULE_W,
    borderBottomColor: FCN_TOKENS.head,
    // Mockup `.tbl .th` left-aligns label headers; only `.th.fn-num` centres.
    alignItems: 'flex-start',
    justifyContent: 'flex-end',
  },
  thNum: { alignItems: 'center' },
  thNumText: { textAlign: 'center' },
  thEnd: { borderRightColor: FCN_TOKENS.rule },
  thText: {
    color: FCN_TOKENS.onband,
    ...FONT_BOLD,
    fontSize: TH,
    lineHeight: 1.2,
    letterSpacing: 0.42,
    textTransform: 'uppercase',
  },
  num: { textAlign: 'center' }, // mockup `.tbl .fn-num{text-align:center}`

  // ---- .sitenotes -----------------------------------------------------------
  sitenotes: {
    flexDirection: 'row',
    borderLeftWidth: 0.5,
    borderRightWidth: 0.5,
    borderBottomWidth: 0.5,
    borderColor: FCN_TOKENS.rule,
  },
  sitenotesK: {
    width: RULED_LABEL_WIDTH,
    paddingVertical: 3,
    paddingHorizontal: 4,
    borderRightWidth: 0.5,
    borderRightColor: FCN_TOKENS.rule,
  },
  sitenotesKText: { ...FONT_BOLD, fontSize: BODY },
  sitenotesV: {
    flex: 1,
    minHeight: 26,
    paddingVertical: 3,
    paddingHorizontal: 4,
  },

  // ---- .nm / .nmbox / .wrow / .mgrid ----------------------------------------
  nm: { flexGrow: 1, flexDirection: 'column' },
  nmbox: {
    flexGrow: 1,
    flexDirection: 'column',
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: FCN_TOKENS.band,
    paddingTop: 4,
    paddingHorizontal: 6,
    // Mockup 8 pt; 7.5 lands the Notes box bottom on the mockup's (Chromium
    // snaps the 1 pt border onto the 0.75 pt grid). Ruling 1634-P3.
    paddingBottom: 7.5,
  },
  nmItem: { marginBottom: 4 },
  // Mockup `.nm > .band`: flex row, space-between, baseline; `.band-prev` is
  // 8 pt on-band text, no tracking, no uppercase.
  nmBand: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    backgroundColor: FCN_TOKENS.band,
    paddingVertical: 2,
    paddingHorizontal: 5,
  },
  nmBandTitle: {
    color: FCN_TOKENS.onband,
    ...FONT_BOLD,
    fontSize: 8,
    lineHeight: 1.25,
    letterSpacing: 0.96,
    textTransform: 'uppercase',
  },
  nmBandPrev: {
    color: FCN_TOKENS.onband,
    ...FONT_BOLD,
    fontSize: 8,
    textAlign: 'right',
    lineHeight: 1.25,
    marginLeft: 8,
  },
  wrow: { flexDirection: 'row' },
  // Mockup `.wf.inl`: bold label, then a 12 pt rule filling the rest of the half.
  // Mockup `.wbox.line{height:12pt}`: the Method / Level Status rule sits 12 pt
  // under the row top, as the bare Date / Staff space does.
  wInlineCell: { flexGrow: 1, flexBasis: 0, flexDirection: 'row', alignItems: 'flex-end', height: RULE_PITCH },
  // react-pdf lineHeight is a multiplier: 9 pt line / 7.5 pt type.
  wInlineLabel: { ...FONT_BOLD, fontSize: CELL, lineHeight: 9 / CELL, marginRight: 6 },
  wRule: { flexGrow: 1, flexShrink: 1, flexBasis: 0, height: RULE_W, backgroundColor: FCN_TOKENS.rule },
  // `.wf.inl` + `.wbox.line.bare`: label beside a full 12 pt write space, no rule.
  wInlineCellBare: { flexGrow: 1, flexBasis: 0, flexDirection: 'row', alignItems: 'flex-end', height: RULE_PITCH },
  // Date / Staff label: 1 pt off the bottom of its 12 pt write space, where the
  // mockup's baseline falls. Ruling 1634-P4.
  wInlineLabelBare: { marginBottom: 1 },
  wInlineBareBox: { flexGrow: 1, flexShrink: 1, flexBasis: 0, height: RULE_PITCH },
  wInlineGap: { marginRight: 8 },
  // Mockup `.ruled-field`: 74 pt label column beside a 24 pt ruled area.
  // Mockup `.ruled-field.notes-row.nm-notes`: 34 pt label column; the boxed
  // area is the one expanding field (flex 1 1 auto, min 24 pt).
  gnField: { flexDirection: 'row', flexGrow: 1, minHeight: 24 },
  // 12 pt line (the ruled pitch) as a multiplier of the 8.5 pt type.
  // paddingTop: Chromium puts the label's half-leading above the baseline, so
  // the mockup's Notes label sits 1.3 pt lower in its box. Ruling 1634-P4.
  gnLabel: { width: 34, ...FONT_BOLD, fontSize: BODY, lineHeight: RULE_PITCH / BODY, paddingTop: 1.3 },
  gnArea: {
    flexGrow: 1,
    flexBasis: 0,
    minHeight: 24,
    borderWidth: RULE_W,
    borderColor: FCN_TOKENS.rule,
    borderRadius: 1.5,
  },

  // Mockup `.mgrid{flex:0 0 auto; grid-auto-rows:15.75pt}`: fixed rows; the
  // Notes box below takes the leftover height.
  mgrid: { flexGrow: 0, flexDirection: 'column', borderLeftWidth: RULE_W, borderLeftColor: FCN_TOKENS.rule },
  mgridHeadRow: { flexDirection: 'row' },
  mgridRow: { flexDirection: 'row', height: MGRID_ROW },
  mgridTh: {
    flex: 1,
    minHeight: 13,
    paddingVertical: 2,
    paddingHorizontal: 4,
    backgroundColor: FCN_TOKENS.head,
    borderRightWidth: RULE_W,
    borderRightColor: FCN_TOKENS.headrule,
    borderBottomWidth: RULE_W,
    borderBottomColor: FCN_TOKENS.head,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mgridCell: {
    flex: 1,
    paddingVertical: 1.0,
    paddingHorizontal: 4,
    borderRightWidth: RULE_W,
    borderRightColor: FCN_TOKENS.rule,
    borderBottomWidth: RULE_W,
    borderBottomColor: FCN_TOKENS.rule,
    justifyContent: 'center',
  },
  mgridRlCell: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start' },
  mgridRlText: { ...FONT_BOLD, fontSize: CELL },
  // `.mgrid .w{background:none}`
  mgridW: {},

  // ---- page 2: .hdr2 / .fn-info / .hydbox / .foot ---------------------------
  hdr2: {
    flexDirection: 'row',
    // Mockup `.fn-hd`: the title starts at the row's top edge, not centred on
    // the 50 pt mark; the row's height still comes from the mark.
    alignItems: 'flex-start',
    paddingBottom: 4,
    borderBottomWidth: 3,
    borderBottomColor: FCN_TOKENS.accent,
  },
  hdr2Logo: { marginRight: 12 },
  hdr2Title: { ...FONT_HEADING_BOLD, fontSize: 17, lineHeight: 1.1, color: FCN_TOKENS.accent, marginTop: 2 },
  // Mockup `.fn-hd`: title baseline 30.8, subtitle 54.9 — 24.1 pt apart.
  hdr2Sub: { fontSize: BODY, color: FCN_TOKENS.muted, marginTop: 5 },

  fnInfo: {
    flexDirection: 'column',
    backgroundColor: FCN_TOKENS.brand50,
    borderLeftWidth: 3,
    borderLeftColor: FCN_TOKENS.accent,
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  fnInfoRow: { flexDirection: 'row' },
  // Mockup `.fn-info{gap:3pt}` with `.kv{min-height:11pt}`: the two rows sit
  // 15.8 pt apart, not 10.
  fnInfoRowGap: { marginBottom: 3 },
  fnInfoKv: { flex: 1, flexDirection: 'row', alignItems: 'flex-end' },
  fnInfoKvGap: { marginRight: 10 },
  fnInfoK: { ...FONT_BOLD, fontSize: BODY, lineHeight: 1, color: FCN_TOKENS.accent, marginRight: 3 },
  fnInfoV: { fontSize: 10, lineHeight: 1.2 },

  hydbox: { borderWidth: RULE_W, borderColor: FCN_TOKENS.rule, flexDirection: 'column' },
  hydTitle: {
    ...FONT_HEADING_BOLD,
    fontSize: 9.5,
    paddingTop: 5,
    paddingHorizontal: 8,
    paddingBottom: 2,
  },
  hydTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },

  // Mockup pass 5 `.hyd` 555x214 (plot 226 -> 166 pt): the 60 pt for the
  // Today's Measurement box comes out of the chart, not the table or type.
  // Mockup `.hyd`: the SVG sits ~11.5 pt below the card title (the title row is
  // 12 pt of type, not a flush band), and the plot's own 14 pt top margin then
  // puts the axis title at 181.6.
  hydImage: { width: CONTENT_WIDTH - 1, height: HYD_HEIGHT, objectFit: 'contain', marginTop: 11.5 },
  hydEmpty: { width: CONTENT_WIDTH - 1, height: HYD_HEIGHT, marginTop: 11.5 },

  // ---- .tm (Today's Measurement) ----------------------------------------------
  // Mockup `.tm-head`: title left, the 8 pt "Last recorded" label right, sitting
  // on the title's baseline. react-pdf ignores `alignItems` for Text inside a row
  // (measured: the label hugs the row's top edge) and a marginTop grows the row
  // by the same amount, pushing the table down. So the label is taken out of
  // flow: `top: 1.9` lands it on the mockup's baseline within 0.05 pt at zero
  // height cost, and left:0/right:0 keeps the box's right edge instead of
  // wrapping. Verified: title 392.12 (mockup 392.04), label 394.02 (394.06),
  // right edge 575.0 (575.3), table header 460.02 (459.8).
  tmHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  tmPrev: { ...FONT_BOLD, fontSize: 8, color: FCN_TOKENS.muted, textAlign: 'right', position: 'absolute', left: 0, right: 0, top: 1.9 },
  tm: {
    borderWidth: 1,
    borderColor: FCN_TOKENS.accent,
    borderRadius: 2,
    paddingHorizontal: 8,
    paddingBottom: 5,
    // color-mix(--fn-accent 7%, --paper)
    backgroundColor: '#eef3f7',
  },
  tmTitle: { ...FONT_HEADING_BOLD, fontSize: 9.5, color: FCN_TOKENS.accent },
  tmSub: { fontSize: 8, color: FCN_TOKENS.muted, marginTop: 0.5 },
  tmLine: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 16,
    marginTop: 3,
    borderBottomWidth: RULE_W,
    borderBottomColor: FCN_TOKENS.accent,
  },
  tmLabel: { fontSize: 8, color: FCN_TOKENS.muted, paddingBottom: 1.5 },
  // `.tm-line .d{flex:0 0 50%}`: half the write line, then the 20 pt gap.
  tmDateCell: { width: '50%', marginRight: 20 },
  tmUnit: { marginLeft: 'auto' },

  foot: {
    marginTop: 'auto',
    borderTopWidth: RULE_W,
    borderTopColor: FCN_TOKENS.rule,
    paddingTop: 8,
    flexDirection: 'column',
  },
  footR1: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 },
  qrblk: { flexDirection: 'column' },
  qrLead: { ...FONT_BOLD, fontSize: CELL, marginBottom: 3 },
  qrImage: { width: 70, height: 70, marginBottom: 3 },
  qrPlaceholder: {
    width: 70,
    height: 70,
    marginBottom: 3,
    borderWidth: 0.5,
    borderColor: FCN_TOKENS.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrUrl: { fontSize: CELL, color: FCN_TOKENS.accent },
  ask: { flex: 1, alignItems: 'flex-end' },
  askQ: { ...FONT_BOLD, fontSize: CELL, marginBottom: 2 },
  // Mockup `.ask{gap:1.5pt}`: 7 pt lines set 12.2 pt apart.
  askLine: { fontSize: 7, color: FCN_TOKENS.muted, lineHeight: 1.5, marginTop: 1.5 },
  emails: { flexDirection: 'row', justifyContent: 'space-between' },
  emailText: { fontSize: 7, color: FCN_TOKENS.muted },
})

