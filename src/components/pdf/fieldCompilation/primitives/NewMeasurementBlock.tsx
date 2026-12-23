import { Text, View } from '@react-pdf/renderer'
import { FCN_TOKENS } from '../styles/tokens'
import { fcnStyles as s } from '../styles/sheet'
import { WInline } from './RuledNote'

export const NewMeasurement = ({ previous }: { previous: string }) => (
  <View style={s.nm} wrap={false}>
    <View style={s.nmBand}>
      <Text style={s.nmBandTitle}>New Measurement</Text>
      <Text style={s.nmBandPrev}>{previous}</Text>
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
              <Text style={s.thText}>{h}</Text>
            </View>
          ))}
        </View>
        {NM_ROWS.map((label) => (
          <View key={label} style={s.mgridRow}>
            <View style={[s.mgridCell, s.mgridRlCell]}>
              <Text style={s.mgridRlText}>{label}</Text>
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
        <Text style={s.gnLabel}>Notes</Text>
        <View style={s.gnArea} />
      </View>
    </View>
  </View>
)

const NM_ROWS = ['Time (24 h)', 'Hold (ft)', 'Cut (ft)', 'DTW Below MP (ft)', 'DTW BGS (ft)']
