import { Document } from '@react-pdf/renderer'
import type { BaseRecord } from '@refinedev/core'
import type { IContact, IObservation, IWell } from '@/interfaces/ocotillo'
import type { SensorDeploymentRow } from '@/utils'
import { buildPdfFilename } from '@/utils'
import { buildFieldSheetModel } from './model/buildFieldSheetModel'
import { FieldSheetPage1 } from './pages/FieldSheetPage1'
import { OwnerPage } from './pages/OwnerPage'

/** The packet's pages, in print order. */
export type SheetPage = 'field-sheet' | 'owner'

/**
 * The single page policy (BDMS-1635). Page 1 always prints; the owner
 * leave-behind prints only when the caller asks for it. `standalone` is
 * wrapping only (own <Document> vs bare pages for a parent document) and
 * never changes the list: single well with owner = 2 pages, without = 1,
 * batch embed = 1 per well unless the dialog turns the owner page on.
 */
export const pagesFor = ({
  includeOwnerPage,
}: {
  standalone: boolean
  includeOwnerPage: boolean
}): SheetPage[] => (includeOwnerPage ? ['field-sheet', 'owner'] : ['field-sheet'])

export const FieldSheetDocument = ({
  well,
  contacts,
  assets,
  observations,
  sensorDeployments = [],
  hydrographImage,
  sampleMethodsBySampleId = {},
  staffBySampleId = {},
  includeConfidentialContacts = true,
  standalone = true,
  includeOwnerPage = false,
  qrDataUrl,
  mapsQrDataUrl,
  fieldStaffContact,
  yearSpan,
  hotlinePhone,
  printedAt,
}: {
  well: IWell
  contacts: IContact[]
  assets: BaseRecord[]
  observations: readonly Partial<IObservation>[]
  sensorDeployments?: SensorDeploymentRow[]
  hydrographImage?: string | null
  sampleMethodsBySampleId?: Record<number, string>
  /** Staff on the visit behind each sample — Last Measurements · Staff. */
  staffBySampleId?: Record<number, string>
  includeConfidentialContacts?: boolean
  /**
   * Document wrapping only. true (default): pages wrapped in their own
   * <Document>. false: bare <Page>s for a parent document (batch export).
   * Does not decide which pages print — that is `includeOwnerPage`.
   */
  standalone?: boolean
  /**
   * Page 2 (owner leave-behind). Off unless the caller asks: single-well
   * preview and download pass true (the preview's Owner Sheet toggle can turn
   * it off); batch passes its dialog value, which starts false.
   */
  includeOwnerPage?: boolean
  qrDataUrl?: string
  /**
   * Page-1 QR beside the ident grid: Google Maps at the well coordinates
   * (buildGoogleMapsQrDataUrl). Omitted/empty -> no image, layout unchanged.
   */
  mapsQrDataUrl?: string | null
  /**
   * Page-2 footer field staff (full name · phone · email). Optional: when omitted
   * the page falls back to the staff named on the latest measurement, matched
   * against the well's loaded contacts.
   */
  fieldStaffContact?: IContact
  /** Chart-title year span from the full history (useWellCompilationData). */
  yearSpan?: string
  /**
   * Page-1 "Printed" date. Application callers omit it (the model uses now);
   * the render harness passes the fixture's fixed value so renders repeat.
   */
  printedAt?: Date
  /**
   * 24-hour line on page 2. Falls back to the well's NM OSE contact phone;
   * with neither, the line is omitted (never a placeholder).
   */
  hotlinePhone?: string
}) => {
  // One model for every page (page 1, owner page; batch and single alike).
  const model = buildFieldSheetModel({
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

  const pages = (
    <>
      {pagesFor({ standalone, includeOwnerPage }).map((page) =>
        page === 'field-sheet' ? (
          <FieldSheetPage1 key={page} well={well} model={model} mapsQrDataUrl={mapsQrDataUrl} />
        ) : (
          <OwnerPage
            key={page}
            well={well}
            model={model}
            hydrographImage={hydrographImage}
            qrDataUrl={qrDataUrl}
            hotlinePhone={hotlinePhone}
            fieldStaffContact={fieldStaffContact}
          />
        )
      )}
    </>
  )

  if (!standalone) return pages

  return (
    <Document
      title={buildPdfFilename(well)}
      subject="Field Compilation Notes"
      author="Ocotillo UI"
    >
      {pages}
    </Document>
  )
}
