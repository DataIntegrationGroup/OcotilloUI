/**
 * Page 1 of the Field Compilation Notes packet: the field sheet.
 */
import { Page, View } from '@react-pdf/renderer'
import type { BaseRecord } from '@refinedev/core'
import type { IContact, IObservation, IWell } from '@/interfaces/ocotillo'
import type { SensorDeploymentRow } from '@/utils'
import { buildFieldSheetModel } from '../model/buildFieldSheetModel'
import { fixed, locationNotesOfType, text } from '../model/format'
import { Contacts } from '../primitives/ContactBlock'
import { Hdr1, Ident } from '../primitives/IdentGrid'
import { InstalledEquipment } from '../primitives/InstalledEquipmentTable'
import { LastMeasurements } from '../primitives/LastMeasurementsTable'
import { NewMeasurement } from '../primitives/NewMeasurementBlock'
import { Photos } from '../primitives/PhotoRail'
import { NoteSection } from '../primitives/RuledNote'
import { fcnStyles as s } from '../styles/sheet'
import { OwnerPage } from './OwnerPage'

export interface FieldSheetPage1Props {
  well: IWell
  contacts: IContact[]
  assets: BaseRecord[]
  observations: readonly Partial<IObservation>[]
  sensorDeployments: SensorDeploymentRow[]
  hydrographImage?: string | null
  sampleMethodsBySampleId: Record<number, string>
  staffBySampleId?: Record<string, string>
  includeConfidentialContacts: boolean
  qrDataUrl?: string
  /** Page-1 Google Maps QR (ident block). Empty -> not drawn. */
  mapsQrDataUrl?: string | null
  /** Page 2 (owner leave-behind); printed only when true. */
  includeOwnerPage?: boolean
  /**
   * 24-hour line on page 2. Falls back to the well's NM OSE contact phone
   * (`agencyPhone`); with neither, the line is omitted.
   */
  hotlinePhone?: string
  /** Backend-resolved staff contact for page 2; wins over the name match. */
  fieldStaffContact?: IContact
  /** Full-history year span from the compilation adapter (chart title). */
  yearSpan?: string
  /** Page-1 "Printed" date; omitted -> now. Fixed by the render harness. */
  printedAt?: Date
}

export const FieldSheetPage1 = ({
  well,
  contacts,
  assets,
  observations,
  sensorDeployments,
  hydrographImage,
  sampleMethodsBySampleId,
  staffBySampleId,
  includeConfidentialContacts,
  includeOwnerPage,
  qrDataUrl,
  mapsQrDataUrl,
  hotlinePhone,
  fieldStaffContact,
  yearSpan,
  printedAt,
}: FieldSheetPage1Props) => {
  const m = buildFieldSheetModel({
    well,
    contacts,
    assets,
    observations,
    sensorDeployments,
    sampleMethodsBySampleId,
    staffBySampleId,
    includeConfidentialContacts,
    yearSpan,
    printedAt,
  })

  // Page-1 top row is a two-column split only when there is something to show
  // in the rail; an empty rail is dead space.
  const hasPhotos = m.images.length > 0

  return (
    <>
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

      {includeOwnerPage === true && (
        <OwnerPage
          well={well}
          model={m}
          hydrographImage={hydrographImage}
          qrDataUrl={qrDataUrl}
          hotlinePhone={hotlinePhone}
          fieldStaffContact={fieldStaffContact}
        />
      )}
    </>
  )
}
