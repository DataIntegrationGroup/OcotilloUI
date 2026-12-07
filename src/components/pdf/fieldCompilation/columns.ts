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

// Mockup pass 7 `.tbl` grid for installed equipment: 1.08 1.02 1.02 1.21 1.18
// 1.02 .87 fr. The proportions are what keep "Cable Length (ft)" and
// "Rec Interval (hr)" on one header line while the notes column still wraps.
export const EQUIP_COLS: Col[] = [
  { key: 'type', label: 'Equipment Type', flex: 1.08 },
  { key: 'model', label: 'Model', flex: 1.02 },
  { key: 'serial', label: 'Serial No', flex: 1.02 },
  { key: 'cable', label: 'Cable Length (ft)', num: true, flex: 1.21 },
  { key: 'interval', label: 'Rec Interval (hr)', num: true, flex: 1.18 },
  { key: 'installed', label: 'Installed', flex: 1.02 },
  { key: 'notes', label: 'Notes', flex: 0.87 },
]

// Mockup `.tbl` grid is `1.1fr 1.4fr 1fr`; MP Height is a well attribute (header
// + page-2 info block), not a per-reading column, so the table stays 3 columns.
export const READING_COLS: Col[] = [
  // Mockup pass 5 `.tbl` grid: 0.6fr 0.95fr 1.85fr.
  { key: 'date', label: 'Date', flex: 0.6 },
  { key: 'bgs', label: 'Depth to water below ground surface (ft)', num: true, flex: 0.95 },
  { key: 'status', label: 'Level Status', flex: 1.85 },
]
