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
import { CONTENT_WIDTH, TOP_MAIN_WIDTH } from '../styles/layout'
import { fnFlexGeometry } from '../styles/flexBudget'
import { fcnStyles as s } from '../styles/sheet'

export interface FieldSheetPage1Props {
  well: IWell
  model: FieldSheetModel
  mapsQrDataUrl?: string | null
}

export const FieldSheetPage1 = ({ well, model: m, mapsQrDataUrl }: FieldSheetPage1Props) => {
  const hasPhotos = m.images.length > 0
  const mainWidth = hasPhotos ? TOP_MAIN_WIDTH : CONTENT_WIDTH
  const measuringNotes = m.measuringNotes
  const flexMode = measuringNotes.trim().length > 0
  const locationNotes = locationNotesOfType(well, 'General')
  const directions = locationNotesOfType(well, 'Directions')
  const geometry = flexMode
    ? fnFlexGeometry({
        primaryContact: m.primaryContact,
        secondaryContact: m.secondaryContact,
        locationNotes,
        directions,
        mpDescription: text(well.measuring_point_description),
        measuringNotes,
        photoCount: m.images.length,
        width: mainWidth,
      })
    : null

  return (
    <Page size="LETTER" style={s.page} >
      <Hdr1 printed={m.printed} />
      <View style={s.top}>
        <View style={flexMode ? (hasPhotos ? s.fnMainFixed : s.fnMainWideFixed) : hasPhotos ? s.fnMain : s.fnMainWide}>
          <Ident well={well} mapsQrDataUrl={mapsQrDataUrl} width={mainWidth} />
          {geometry ? <View style={{ height: geometry.q0 }} /> : null}
          <Contacts primary={m.primaryContact} secondary={m.secondaryContact} width={mainWidth} />
          {geometry ? <View style={{ height: geometry.q0 }} /> : null}
          <NoteSection
            locationNotes={locationNotes}
            directions={directions}
            measuringNotes={measuringNotes}
            mpDescription={text(well.measuring_point_description)}
            width={mainWidth}
            spacer={geometry?.q0}
            notesEnvelope={geometry?.notesEnvelope}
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
