import { Text, View } from '@react-pdf/renderer'
import { fcnStyles as s } from '../styles/sheet'
import { RULE_PITCH } from '../styles/tokens'

/**
 * Mockup `.ruled-field`: 74 pt label beside a text area. Pass 4/5 (Liz,
 * 2026-11-30) dropped the writing rules: `plain` is text only, `boxed` is the
 * Pre-Visit write-in box (`.rule-area.boxed.plain`, .75 pt, 1.5 pt radius).
 */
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

/**
 * Page-1 note blocks under the contacts: Pre-Visit / Location / Directions /
 * MP Description, which ends the notes. Well Depth / MP Height live in the
 * identity grid now (mockup pass 10). Values arrive as printed strings (the
 * page owns data shaping).
 */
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
    {/* No Pre-Visit note type exists in the backend yet, so this field prints
        blank by design — it is where pre-visit notes will go once recorded
        (Rob, 2026-11-22). */}
    <RuledField label="Pre-Visit Notes" value="" lines={3} boxed />
    <RuledField label="Location Notes" value={locationNotes} lines={3} />
    <RuledField label="Directions" value={directions} lines={3} />
    <RuledField label="MP Description" value={mpDescription} lines={2} />
  </>
)

// Mockup `.wf.inl`: bold label with a 12 pt rule filling the rest of the cell.
// `bare` is `.wbox.line.bare` — the label sits beside an empty 12 pt write space
// with no rule of its own (pass 8 Date / Staff).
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
