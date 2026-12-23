import { Page, View } from '@react-pdf/renderer'
import type { IWell } from '@/interfaces/ocotillo'
import { locationNotesOfType, text } from '../model/format'
import type { FieldSheetModel } from '../model/types'
import { Contacts } from '../primitives/ContactBlock'
import { Hdr1, Ident } from '../primitives/IdentGrid'
import { EquipmentBlock } from '../primitives/EquipmentBlock'
import { LastMeasurements } from '../primitives/LastMeasurementsTable'
import { NewMeasurement } from '../primitives/NewMeasurementBlock'
import { Photos } from '../primitives/PhotoRail'
import { NoteSection } from '../primitives/RuledNote'
import { fcnStyles as s } from '../styles/sheet'

export interface FieldSheetPage1Props {
  well: IWell
  model: FieldSheetModel
  mapsQrDataUrl?: string | null
}

export const FieldSheetPage1 = ({ well, model: m, mapsQrDataUrl }: FieldSheetPage1Props) => {
  const hasPhotos = m.images.length > 0

  return (
    <Page size="LETTER" style={s.page}>
      <Hdr1 printed={m.printed} />
      <View style={s.top}>
        <View style={hasPhotos ? s.fnMain : s.fnMainWide}>
          <Ident well={well} mapsQrDataUrl={mapsQrDataUrl} />
          <Contacts primary={m.primaryContact} secondary={m.secondaryContact} />
          <NoteSection
            locationNotes={locationNotesOfType(well, 'General')}
            directions={locationNotesOfType(well, 'Directions')}
            mpDescription={text(well.measuring_point_description)}
          />
        </View>
        {hasPhotos ? <Photos images={m.images} /> : null}
      </View>
      <LastMeasurements rows={m.lastRows} unit={m.depthUnit} />
      <EquipmentBlock items={m.equipment} />
      <NewMeasurement previous={m.previous} />
    </Page>
  )
}
