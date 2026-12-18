import {
  PDF_FONT,
  PDF_FONT_BOLD,
  PDF_FONT_HEADING_BOLD,
  PDF_FONT_HEADING_EXTRABOLD,
  PDF_FONT_TABULAR_BOLD,
  PDF_FONT_TABULAR_REGULAR,
} from '../../fonts'

export const FCN_TOKENS = {
  ink: '#0f172a',
  onband: '#ffffff',
  band: '#143d5b',
  head: '#143d5b',
  headrule: '#0f5786',
  rule: '#828690',
  amber: '#f2e9d2',
  write: '#eeeff0',
  muted: '#64748b',
  accent: '#0f5786',
  frame: '#d9dadd',
  brand50: '#eff8fd',
  destructive: '#dc2626',
  paper: '#ffffff',
} as const

export const FONT = PDF_FONT
export const FONT_BOLD = PDF_FONT_BOLD
export const FONT_HEADING_BOLD = PDF_FONT_HEADING_BOLD
export const FONT_HEADING_EXTRABOLD = PDF_FONT_HEADING_EXTRABOLD
export const FONT_TABULAR_REGULAR = PDF_FONT_TABULAR_REGULAR
export const FONT_TABULAR_BOLD = PDF_FONT_TABULAR_BOLD

export const PAGE_MARGIN = 28
export const CONTENT_WIDTH = 612 - 2 * PAGE_MARGIN
export const TOP_COL_GAP = 10
export const TOP_PHOTOS_WIDTH = 104
export const TOP_MAIN_WIDTH = CONTENT_WIDTH - TOP_COL_GAP - TOP_PHOTOS_WIDTH

export const RULE_PITCH = 12
export const RULE_W = 0.75
export const MGRID_ROW = 18
export const READING_ROW = 15
export const TBL_LINE = 9.12
export const TBL_PAD = (READING_ROW - RULE_W - TBL_LINE) / 2
export const HYD_HEIGHT = 228
export const RULED_LABEL_WIDTH = 74

export const BODY = 8.5
export const CELL = 7.5
export const TH = 7
