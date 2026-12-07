import { View } from '@react-pdf/renderer'
import { EQUIP_COLS } from '../model/columns'
import type { Row } from '../model/types'
import { fcnStyles as s } from '../styles/sheet'
import { Band } from './IdentGrid'
import { PdfTable as Tbl } from './PdfTable'

export const InstalledEquipment = ({ rows }: { rows: Row[] }) => (
  <View style={[s.sect, s.ieBlock]} wrap={false}>
    <Band>Installed Equipment</Band>
    <Tbl cols={EQUIP_COLS} rows={rows} />
  </View>
)
