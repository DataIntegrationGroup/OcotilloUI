import { Document } from '@react-pdf/renderer'
import type { BaseRecord } from '@refinedev/core'
import type { IContact, IObservation, IWell } from '@/interfaces/ocotillo'
import type { SensorDeploymentRow } from '@/utils'
import { buildPdfFilename } from '@/utils'
import { buildFieldSheetModel } from './model/buildFieldSheetModel'
import { FieldSheetPage1 } from './pages/FieldSheetPage1'
import { OwnerPage } from './pages/OwnerPage'

export type SheetPage = 'field-sheet' | 'owner'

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
  printedAt,
}: {
  well: IWell
  contacts: IContact[]
  assets: BaseRecord[]
  observations: readonly Partial<IObservation>[]
  sensorDeployments?: SensorDeploymentRow[]
  hydrographImage?: string | null
  sampleMethodsBySampleId?: Record<number, string>
  staffBySampleId?: Record<number, string>
  includeConfidentialContacts?: boolean
  standalone?: boolean
  includeOwnerPage?: boolean
  qrDataUrl?: string
  mapsQrDataUrl?: string | null
  fieldStaffContact?: IContact
  yearSpan?: string
  printedAt?: Date
}) => {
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
