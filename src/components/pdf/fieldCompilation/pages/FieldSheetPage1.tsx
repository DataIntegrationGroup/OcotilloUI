/**
 * Page 1 of the Field Compilation Notes packet: the field sheet.
 */
import { Page, View } from '@react-pdf/renderer'
import type { IWell } from '@/interfaces/ocotillo'
import { fixed, locationNotesOfType, text } from '../model/format'
import type { FieldSheetModel } from '../model/types'
import { Contacts } from '../primitives/ContactBlock'
import { Hdr1, Ident } from '../primitives/IdentGrid'
import { InstalledEquipment } from '../primitives/InstalledEquipmentTable'
import { LastMeasurements } from '../primitives/LastMeasurementsTable'
import { NewMeasurement } from '../primitives/NewMeasurementBlock'
import { Photos } from '../primitives/PhotoRail'
import { NoteSection } from '../primitives/RuledNote'
import { fcnStyles as s } from '../styles/sheet'

export interface FieldSheetPage1Props {
  well: IWell
  /** The sheet model, built once by FieldSheetDocument for both pages. */
  model: FieldSheetModel
  /** Page-1 Google Maps QR (ident block). Empty -> not drawn. */
  mapsQrDataUrl?: string | null
}

/** Page 1 only: which pages print is FieldSheetDocument's `pagesFor`. */
export const FieldSheetPage1 = ({ well, model: m, mapsQrDataUrl }: FieldSheetPage1Props) => {
  // Page-1 top row is a two-column split only when there is something to show
  // in the rail; an empty rail is dead space.
  const hasPhotos = m.images.length > 0

  return (
    <Page size="LETTER" style={s.page}>
      <Hdr1 printed={m.printed} />
      <View style={s.top}>
        {/* Photos are the only reason the top row is split: with none on file
            the main column takes the full width and the freed height flows
            into the ruled measurement area below (Rob, 2026-11-28). */}
        <View style={hasPhotos ? s.fnMain : s.fnMainWide}>
          <Ident well={well} mapsQrDataUrl={mapsQrDataUrl} />
          <Contacts primary={m.primaryContact} secondary={m.secondaryContact} />
          <NoteSection
            locationNotes={locationNotesOfType(well, 'General')}
            directions={locationNotesOfType(well, 'Directions')}
            mpDescription={text(well.measuring_point_description)}
            wellDepth={fixed(well.well_depth)}
            mpHeight={fixed(well.measuring_point_height)}
          />
        </View>
        {hasPhotos ? <Photos images={m.images} /> : null}
      </View>
      <LastMeasurements rows={m.lastRows} unit={m.depthUnit} />
      <InstalledEquipment rows={m.equipmentRows} />
      <NewMeasurement previous={m.previous} />
    </Page>
  )
}
