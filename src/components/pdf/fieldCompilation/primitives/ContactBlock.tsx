import { Text, View } from '@react-pdf/renderer'
import type { IContact } from '@/interfaces/ocotillo'
import { mobileOf, phoneOf, text } from '../model/format'
import { fcnStyles as s } from '../styles/sheet'
import { Kv } from './IdentGrid'

export const Contacts = ({ primary, secondary }: { primary?: IContact; secondary?: IContact }) => (
  <View style={s.contacts}>
    <View style={[s.card, s.cardGap]}>
      <Text style={s.cardHead}>Primary Contact</Text>
      <Kv k="Name" v={text(primary?.name)} />
      <Kv k="Role / Relationship" v={text(primary?.role)} />
      <Kv k="Phone" v={phoneOf(primary)} />
      {mobileOf(primary) ? <Kv k="Mobile" v={mobileOf(primary)} /> : null}
    </View>
    <View style={s.card}>
      <Text style={s.cardHead}>Secondary Contact</Text>
      <Kv k="Name" v={text(secondary?.name)} />
      <Kv k="Role / Relationship" v={text(secondary?.role)} />
      <Kv k="Phone" v={phoneOf(secondary)} />
    </View>
  </View>
)
