export type Col = { label: string; key: string; num?: boolean; flex?: number }

export const LAST_COLS: Col[] = [
  { key: 'date', label: 'Date', flex: 0.9 },
  { key: 'dtw', label: 'DTW Below MP (ft)', num: true, flex: 1.1 },
  { key: 'method', label: 'Method', flex: 0.8 },
  { key: 'status', label: 'Level Status', flex: 0.9 },
  { key: 'staff', label: 'Staff', flex: 0.7 },
  { key: 'siteNotes', label: 'Site Notes', flex: 2.4 },
]

export const READING_COLS: Col[] = [
  { key: 'date', label: 'Date', flex: 0.55 },
  { key: 'bgs', label: 'Depth to water below ground surface (ft)', num: true, flex: 1.5 },
  { key: 'status', label: 'Level Status', flex: 1.8 },
]
