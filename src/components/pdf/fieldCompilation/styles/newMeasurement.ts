/**
 * Page-1 New Measurement block styles (mockup `.nm` / `.nmbox` / `.wrow` /
 * `.mgrid`). Split from sheet.ts for size only; sheet.ts merges them into
 * `fcnStyles`, so primitives read every page-1 key from one object.
 */
import { StyleSheet } from '@react-pdf/renderer'
import {
  BODY,
  CELL,
  FCN_TOKENS,
  FONT_BOLD,
  MGRID_ROW,
  RULE_PITCH,
  RULE_W,
} from './tokens'

export const newMeasurementStyles = StyleSheet.create({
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
})
