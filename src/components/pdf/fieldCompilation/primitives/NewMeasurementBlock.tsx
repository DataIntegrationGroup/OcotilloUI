import { View } from '@react-pdf/renderer'
import { CONTENT_WIDTH, NM_BAND_PADDING, NM_PREV_GAP } from '../styles/layout'
import { FCN_TOKENS } from '../styles/tokens'
import { fcnStyles as s } from '../styles/sheet'
import { FcnText } from './FcnText'
import { measureStyledText, resolveTypography } from './fitText'
import { WInline } from './RuledNote'

const NM_ROWS = ['Time (24 h)', 'Hold (ft)', 'Cut (ft)', 'DTW Below MP (ft)', 'DTW BGS (ft)']

export const NewMeasurement = ({ previous }: { previous: string }) => {
  const bandInnerWidth = CONTENT_WIDTH - NM_BAND_PADDING * 2
  const titleWidth = measureStyledText('New Measurement', s.nmBandTitle)
  const prevType = resolveTypography(s.nmBandPrev)
  const prevFit = {
    width: bandInnerWidth - titleWidth - NM_PREV_GAP,
    height: prevType.fontSize * prevType.lineHeight,
    lines: 1,
  }
  return (
    <View style={s.nm} wrap={false}>
      <View style={s.nmBand}>
        <FcnText style={s.nmBandTitle}>New Measurement</FcnText>
        <FcnText style={s.nmBandPrev} fit={prevFit}>
          {previous}
        </FcnText>
      </View>
      <View style={s.nmbox}>
        <View style={[s.wrow, s.nmItem]}>
          <WInline label="Date (MM/DD/YYYY)" bare />
          <WInline label="Staff" bare last />
        </View>
        <View style={[s.mgrid, s.nmItem]}>
          <View style={s.mgridHeadRow}>
            {['', 'M1', 'M2', 'M3', 'M4', 'M5'].map((h, i) => (
              <View
                key={h || 'corner'}
                style={i === 5 ? [s.mgridTh, { borderRightColor: FCN_TOKENS.rule }] : s.mgridTh}
              >
                <FcnText style={s.thText}>{h}</FcnText>
              </View>
            ))}
          </View>
          {NM_ROWS.map((label) => (
            <View key={label} style={s.mgridRow}>
              <View style={[s.mgridCell, s.mgridRlCell]}>
                <FcnText style={s.mgridRlText}>{label}</FcnText>
              </View>
              {[1, 2, 3, 4, 5].map((m) => (
                <View key={m} style={[s.mgridCell, s.mgridW]} />
              ))}
            </View>
          ))}
        </View>
        <View style={[s.wrow, s.nmItem]}>
          <WInline label="Method" />
          <WInline label="Level Status" last />
        </View>
        <View style={s.gnField}>
          <FcnText style={s.gnLabel}>Notes</FcnText>
          <View style={s.gnArea} />
        </View>
      </View>
    </View>
  )
}
