import { View } from '@react-pdf/renderer'
import { LAST_COLS } from '../model/columns'
import type { Row } from '../model/types'
import { fcnStyles as s } from '../styles/sheet'
import { Band } from './IdentGrid'
import { PdfTable as Tbl } from './PdfTable'

/** 5a · Last Measurements — 6 columns with proportional Site Notes. */
export const LastMeasurements = ({ rows, unit }: { rows: Row[]; unit: string }) => (
  <View style={[s.sect, s.lmBlock]} wrap={false}>
    <Band>Last Measurements</Band>
    <Tbl
      cols={LAST_COLS.map((c) => (c.key === 'dtw' ? { ...c, label: `DTW Below MP (${unit})` } : c))}
      rows={rows}
      cellStyle={s.lmTd}
      cellTextStyle={s.lmTdText}
    />
  </View>
)
