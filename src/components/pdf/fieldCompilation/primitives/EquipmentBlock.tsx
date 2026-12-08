/**
 * Page-1 installed equipment (mockup pass 12, `.eq`): one block per device —
 * a 94 pt name slot beside label/value pairs. Missing facts simply do not
 * print; the settings line appears only when a setting exists; notes ride the
 * settings line pushed right, otherwise the end of line 1 — never their own
 * line. No devices -> nothing renders, band included (G2/G7).
 */
import { Text, View } from '@react-pdf/renderer'
import type { EquipmentItem } from '../model/types'
import { fcnStyles as s } from '../styles/sheet'
import { Band } from './IdentGrid'

const Pair = ({ k, v }: { k: string; v: string }) => (
  <View style={s.eqPair} wrap={false}>
    <Text style={s.eqLabel}>{k}</Text>
    <Text style={s.eqValue}>{v}</Text>
  </View>
)

export const EquipmentBlock = ({ items }: { items: EquipmentItem[] }) => {
  if (items.length === 0) return null
  return (
    <View style={[s.sect, s.ieBlock]} wrap={false}>
      <Band>Installed Equipment</Band>
      <View style={s.eq}>
        {items.map((item, i) => {
          // The note belongs to the settings line when there is one (pushed
          // right); otherwise it is appended at the end of line 1.
          const noteOnSettings = item.settings.length > 0 && Boolean(item.notes)
          return (
            <View key={i} style={s.eqItem} wrap={false}>
              <Text style={s.eqName}>{item.name}</Text>
              <View style={s.eqMain}>
                <View style={s.eqLine} wrap={false}>
                  {item.facts.map(([k, v], j) => (
                    <Pair key={j} k={k} v={v} />
                  ))}
                  {!noteOnSettings && item.notes ? (
                    <Text style={s.eqNote}>{item.notes}</Text>
                  ) : null}
                </View>
                {item.settings.length > 0 ? (
                  <View style={[s.eqLine, s.eqSet]} wrap={false}>
                    {item.settings.map(([k, v], j) => (
                      <Pair key={j} k={k} v={v} />
                    ))}
                    {noteOnSettings ? (
                      <Text style={[s.eqNote, s.eqNoteRight]}>{item.notes}</Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
            </View>
          )
        })}
      </View>
    </View>
  )
}
