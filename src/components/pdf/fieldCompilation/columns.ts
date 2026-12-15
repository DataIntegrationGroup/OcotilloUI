export const lastMeasurementsColumns = [
  { key: 'date', label: 'Date', width: '20%' },
  { key: 'dtw', label: 'DTW (ft)', width: '20%' },
  { key: 'mpHeight', label: 'MP Ht (ft)', width: '14%' },
  { key: 'method', label: 'Method', width: '18%' },
  { key: 'status', label: 'Level Status', width: '28%' },
] as const

export const equipmentColumns = [
  { key: 'sensor_type', label: 'Equipment Type', width: '20%' },
  { key: 'sensor_model', label: 'Model', width: '14%' },
  { key: 'serial_no', label: 'Serial No', width: '16%' },
  { key: 'hanging_cable_length', label: 'Cable Length', width: '14%' },
  { key: 'recording_interval_display', label: 'Rec Interval', width: '16%' },
  { key: 'datetime_installed', label: 'Installed', width: '20%' },
] as const

export const manualMeasurementColumns = [
  { key: 'date', label: 'Date', width: '22%' },
  { key: 'dtw', label: 'DTW (ft)', width: '26%' },
  { key: 'mpHeight', label: 'MP Ht (ft)', width: '16%' },
  { key: 'status', label: 'Level Status', width: '36%' },
] as const

export const siteNoteColumns = [
  { key: 'date', label: 'Date', width: '20%' },
  { key: 'note', label: 'Note', width: '80%' },
] as const

export const equipmentNoteColumns = [
  { key: 'note', label: 'Note', width: '100%' },
] as const

export const cutMethodColumns = ['M1', 'M2', 'M3', 'M4', 'M5'] as const
export const cutMethodRows = [
  'Time',
  'Hold',
  'Cut',
  'Tape Correction',
  'WL below MP',
  'MP Correction',
] as const
