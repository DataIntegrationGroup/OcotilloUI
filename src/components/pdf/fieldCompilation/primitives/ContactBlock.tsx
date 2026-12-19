import { View } from '@react-pdf/renderer'
import type { IContact } from '@/interfaces/ocotillo'
import { mobileOf, phoneOf, text } from '../model/format'
import { CONTACT_GAP } from '../styles/layout'
import { fcnStyles as s } from '../styles/sheet'
import { FcnText } from './FcnText'
import { Kv } from './IdentGrid'

export const Contacts = ({
  primary,
  secondary,
  width,
}: {
  primary?: IContact
  secondary?: IContact
  width: number
}) => {
  const cardWidth = (width - CONTACT_GAP) / 2
  return (
    <View style={s.contacts}>
      <View style={[s.card, s.cardGap]}>
        <FcnText style={s.cardHead}>Primary Contact</FcnText>
        <Kv k="Name" v={text(primary?.name)} width={cardWidth} />
        <Kv k="Role / Relationship" v={text(primary?.role)} width={cardWidth} />
        <Kv k="Phone" v={phoneOf(primary)} width={cardWidth} />
        {mobileOf(primary) ? <Kv k="Mobile" v={mobileOf(primary)} width={cardWidth} /> : null}
      </View>
      <View style={s.card}>
        <FcnText style={s.cardHead}>Secondary Contact</FcnText>
        <Kv k="Name" v={text(secondary?.name)} width={cardWidth} />
        <Kv k="Role / Relationship" v={text(secondary?.role)} width={cardWidth} />
        <Kv
          k="Phone"
          v={phoneOf(secondary) || mobileOf(secondary)}
          width={cardWidth}
        />
      </View>
    </View>
  )
}
