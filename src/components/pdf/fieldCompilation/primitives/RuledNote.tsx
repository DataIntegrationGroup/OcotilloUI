import { View } from '@react-pdf/renderer'
import {
  RULED_BOX_INSET,
  RULED_LABEL_WIDTH,
  RULED_RIGHT_INSET,
} from '../styles/layout'
import { measuringNotesFlexLayout } from '../styles/flexBudget'
import { fcnStyles as s } from '../styles/sheet'
import { BODY, RULE_PITCH } from '../styles/tokens'
import { FcnText } from './FcnText'

export const RuledField = ({
  label,
  value,
  lines,
  boxed,
  minH,
  width,
}: {
  label: string
  value: string
  lines: number
  boxed?: boolean
  minH?: number
  width: number
}) => {
  const areaWidth =
    width - RULED_LABEL_WIDTH - RULED_RIGHT_INSET - (boxed ? RULED_BOX_INSET : 0)
  return (
    <View style={s.ruledField} wrap={false}>
      <FcnText style={s.ruledLabel}>{label}</FcnText>
      <View
        style={[
          s.ruledArea,
          boxed ? s.ruledBoxed : {},
          { minHeight: minH ?? lines * RULE_PITCH },
        ]}
      >
        <FcnText
          style={[s.ruledText, { lineHeight: RULE_PITCH / BODY }]}
          fit={{ width: areaWidth, height: lines * RULE_PITCH, lines }}
        >
          {value}
        </FcnText>
      </View>
    </View>
  )
}

export const NoteSection = ({
  locationNotes,
  directions,
  measuringNotes,
  mpDescription,
  width,
  spacer,
  notesEnvelope,
}: {
  locationNotes: string
  directions: string
  measuringNotes: string
  mpDescription: string
  width: number
  spacer?: number
  notesEnvelope?: number
}) => (
  <>
    <RuledField label="Pre-Visit Notes" value="" lines={3} boxed minH={34.64} width={width} />
    {spacer !== undefined ? <View style={{ height: spacer }} /> : null}
    <RuledField label="Location Notes" value={locationNotes} lines={3} minH={35.06} width={width} />
    {spacer !== undefined ? <View style={{ height: spacer }} /> : null}
    <RuledField label="Directions" value={directions} lines={3} minH={35.3} width={width} />
    {measuringNotes.trim() ? (
      <>
        <MeasuringNotesField value={measuringNotes} width={width} envelope={notesEnvelope ?? 4} />
        {spacer !== undefined && notesEnvelope !== undefined ? (
          <View style={{ height: Math.max(0, notesEnvelope - measuringNotesFlexLayout(measuringNotes, width, notesEnvelope).height) }} />
        ) : null}
      </>
    ) : null}
    <RuledField
      label="MP Description"
      value={mpDescription}
      lines={2}
      minH={26.4}
      width={width}
    />
  </>
)

const MeasuringNotesField = ({
  value,
  width,
  envelope,
}: {
  value: string
  width: number
  envelope: number
}) => (
  <View style={{ flexDirection: 'row', alignItems: 'flex-start' }} wrap={false}>
    <FcnText
      style={s.ruledLabel}
      fit={{ width: RULED_LABEL_WIDTH, height: envelope, lines: 1 }}
    >
      Measurement Notes
    </FcnText>
    <View style={s.ruledArea}>
      <FcnText
        style={[s.ruledText, { lineHeight: RULE_PITCH / BODY }]}
        fit={{
          width: width - RULED_LABEL_WIDTH - RULED_RIGHT_INSET,
          height: envelope,
        }}
      >
        {value}
      </FcnText>
    </View>
  </View>
)

export const WInline = ({
  label,
  last,
  bare,
}: {
  label: string
  last?: boolean
  bare?: boolean
}) => (
  <View
    style={
      bare
        ? [s.wInlineCellBare, last ? {} : s.wInlineGap]
        : last
          ? s.wInlineCell
          : [s.wInlineCell, s.wInlineGap]
    }
  >
    <FcnText style={bare ? [s.wInlineLabel, s.wInlineLabelBare] : s.wInlineLabel}>{label}</FcnText>
    {bare ? <View style={s.wInlineBareBox} /> : <View style={s.wRule} />}
  </View>
)
