/**
 * Styles used only by the owner leave-behind (page 2). Values copied
 * unchanged from the former styles.ts.
 */
import { StyleSheet } from '@react-pdf/renderer'
import {
  BODY,
  CELL,
  CONTENT_WIDTH,
  FCN_TOKENS,
  FONT_BOLD,
  FONT_HEADING_BOLD,
  HYD_HEIGHT,
  RULE_W,
} from './tokens'

export const ownerStyles = StyleSheet.create({
  /** Page-2 wrapper: the owner leave-behind. */
  p2Block: { marginBottom: 10 },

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
  // Mockup `.tblnote` (G4): muted note under the readings table.
  tblNote: { fontSize: 7.6, lineHeight: 1.35, color: FCN_TOKENS.muted },
  emailText: { fontSize: 7, color: FCN_TOKENS.muted },
})
