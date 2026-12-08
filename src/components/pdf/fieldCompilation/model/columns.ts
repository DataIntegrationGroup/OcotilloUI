/**
 * Field Compilation Notes table columns: keys, header labels and fr widths
 * (mockup `.tbl` grid tracks). Pure data, shared by both pages.
 */

export type Col = { label: string; key: string; num?: boolean; flex?: number }

// Proportions mirror the mockup grid (0.9fr 1.1fr 0.8fr 0.9fr 0.7fr 2.4fr) — the
// wider DTW column is what keeps "DTW BELOW MP (FT)" on one line.
export const LAST_COLS: Col[] = [
  { key: 'date', label: 'Date', flex: 0.9 },
  { key: 'dtw', label: 'DTW Below MP (ft)', num: true, flex: 1.1 },
  { key: 'method', label: 'Method', flex: 0.8 },
  { key: 'status', label: 'Level Status', flex: 0.9 },
  { key: 'staff', label: 'Staff', flex: 0.7 },
  { key: 'siteNotes', label: 'Site Notes', flex: 2.4 },
]

// Mockup `.tbl` grid is `1.1fr 1.4fr 1fr`; MP Height is a well attribute (header
// + page-2 info block), not a per-reading column, so the table stays 3 columns.
export const READING_COLS: Col[] = [
  // Mockup pass 12 `.tbl` grid: 0.55fr 1.5fr 1.8fr — the header row no longer
  // wraps (PdfTable sets nowrap), so the tracks can narrow.
  { key: 'date', label: 'Date', flex: 0.55 },
  { key: 'bgs', label: 'Depth to water below ground surface (ft)', num: true, flex: 1.5 },
  { key: 'status', label: 'Level Status', flex: 1.8 },
]
