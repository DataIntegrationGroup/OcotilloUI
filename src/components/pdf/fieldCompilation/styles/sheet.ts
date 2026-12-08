/**
 * Shared and page-1 styles (mockup `field-notes-mockup.html`, in points).
 * Values copied unchanged from the former styles.ts.
 */
import { StyleSheet } from '@react-pdf/renderer'
import { newMeasurementStyles } from './newMeasurement'
import {
  BODY,
  CELL,
  CONTENT_WIDTH,
  FCN_TOKENS,
  FONT,
  FONT_BOLD,
  FONT_HEADING_BOLD,
  PAGE_MARGIN,
  RULED_LABEL_WIDTH,
  RULE_PITCH,
  RULE_W,
  TBL_LINE,
  TBL_PAD,
  TH,
  TOP_COL_GAP,
  TOP_MAIN_WIDTH,
  TOP_PHOTOS_WIDTH,
} from './tokens'

const sheetStyles = StyleSheet.create({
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
  // Mockup `.top .fn-main{gap:4pt;justify-content:space-between}` (pass 10) —
  // the rhythm belongs to the column, and the items spread so the column ends
  // flush with the photo rail / Last Measurements band.
  fnMain: {
    width: TOP_MAIN_WIDTH,
    marginRight: TOP_COL_GAP,
    flexDirection: 'column',
    gap: 4,
    justifyContent: 'space-between',
  },
  // No assets on file: no photo rail, so the column takes the whole content
  // width instead of leaving an empty 104 pt track (Rob, 2026-11-28).
  fnMainWide: {
    width: CONTENT_WIDTH,
    flexDirection: 'column',
    gap: 4,
    justifyContent: 'space-between',
  },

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

  // ---- .eq: installed equipment label/value blocks (mockup pass 12) --------
  // `.eq{border-top:.75;border-left:.75}` — the wrapper opens the grid; every
  // device closes it with its own bottom/right rules.
  eq: {
    flexDirection: 'column',
    borderTopWidth: RULE_W,
    borderTopColor: FCN_TOKENS.rule,
    borderLeftWidth: RULE_W,
    borderLeftColor: FCN_TOKENS.rule,
  },
  // `.eq .it{grid-template-columns:94pt minmax(0,1fr);column-gap:7pt;row-gap:.5pt;padding:2.2pt 4pt 2.2pt 6pt;border-bottom:.75;border-right:.75}`
  eqItem: {
    flexDirection: 'row',
    paddingTop: 2.2,
    paddingBottom: 2.2,
    paddingLeft: 6,
    paddingRight: 4,
    borderBottomWidth: RULE_W,
    borderBottomColor: FCN_TOKENS.rule,
    borderRightWidth: RULE_W,
    borderRightColor: FCN_TOKENS.rule,
  },
  // `.eq .dn{font-weight:700;font-size:7.5pt;white-space:nowrap}` + the 7 pt
  // column gap as a margin (the name never wraps out of its slot).
  eqName: { width: 94, marginRight: 7, ...FONT_BOLD, fontSize: 7.5, whiteSpace: 'nowrap' },
  eqMain: { flex: 1, flexDirection: 'column', rowGap: 0.5, minWidth: 0 },
  // `.eq .ln{display:flex;flex-wrap:wrap;gap:0 8pt;font-size:7.4pt}` — labels
  // print as written (BRIEF gate greps the mixed-case contract strings).
  eqLine: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, fontSize: 7.4 },
  // `.eq .ln.set{gap:0 6.5pt;font-size:6.5pt}` — only when a setting exists.
  eqSet: { columnGap: 6.5, fontSize: 6.5 },
  // `.eq .pr{display:inline-flex;gap:2.5pt}`
  eqPair: { flexDirection: 'row', alignItems: 'baseline' },
  // `.eq .k{font-weight:700;font-size:6.5pt;letter-spacing:.05em;color:muted;
  // text-transform:uppercase}` (.05em at 6.5 pt ≈ 0.33 pt)
  eqLabel: { ...FONT_BOLD, fontSize: 6.5, letterSpacing: 0.33, color: FCN_TOKENS.muted, marginRight: 2.5, textTransform: 'uppercase' },
  // `.eq .v{font-variant-numeric:tabular-nums}` — no font feature in react-pdf;
  // the default numeric rendering stands.
  eqValue: {},
  // `.eq .nt{color:muted;font-size:7pt}` / `.eq .ln.set .nt{margin-left:auto}`
  eqNote: { fontSize: 7, color: FCN_TOKENS.muted },
  eqNoteRight: { marginLeft: 'auto' as unknown as number },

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
})

/** Every shared / page-1 key (StyleSheet.create returns its input). */
export const fcnStyles = { ...sheetStyles, ...newMeasurementStyles }
