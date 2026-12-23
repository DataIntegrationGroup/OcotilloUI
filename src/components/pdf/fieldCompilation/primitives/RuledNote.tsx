import { Text, View } from '@react-pdf/renderer'
import { fcnStyles as s } from '../styles/sheet'
import { RULE_PITCH } from '../styles/tokens'

export const RuledField = ({
  label,
  value,
  lines,
  boxed,
}: {
  label: string
  value: string
  lines: number
  boxed?: boolean
}) => (
  <View style={s.ruledField} wrap={false}>
    <Text style={s.ruledLabel}>{label}</Text>
    <View style={[s.ruledArea, boxed ? s.ruledBoxed : {}, { minHeight: lines * RULE_PITCH }]}>
      <Text style={s.ruledText}>{value}</Text>
    </View>
  </View>
)

export const NoteSection = ({
  locationNotes,
  directions,
  mpDescription,
}: {
  locationNotes: string
  directions: string
  mpDescription: string
}) => (
  <>
    <RuledField label="Pre-Visit Notes" value="" lines={3} boxed />
    <RuledField label="Location Notes" value={locationNotes} lines={3} />
    <RuledField label="Directions" value={directions} lines={3} />
    <RuledField label="MP Description" value={mpDescription} lines={2} />
  </>
)

export const WInline = ({ label, last, bare }: { label: string; last?: boolean; bare?: boolean }) => (
  <View
    style={
      bare
        ? [s.wInlineCellBare, last ? {} : s.wInlineGap]
        : last
          ? s.wInlineCell
          : [s.wInlineCell, s.wInlineGap]
    }
  >
    <Text style={bare ? [s.wInlineLabel, s.wInlineLabelBare] : s.wInlineLabel}>{label}</Text>
    {bare ? <View style={s.wInlineBareBox} /> : <View style={s.wRule} />}
  </View>
)
