import { Document } from '@react-pdf/renderer'
import type { BaseRecord } from '@refinedev/core'
import type { IContact, IObservation, IWell } from '@/interfaces/ocotillo'
import type { SensorDeploymentRow } from '@/utils/SensorDeploymentRows'
import { buildPdfFilename } from '@/utils/BuildPdfFilename'
import { buildFieldSheetModel } from './model/buildFieldSheetModel'
import { FieldSheetPage1 } from './pages/FieldSheetPage1'
import { OwnerPage } from './pages/OwnerPage'

export type SheetPage = 'field-sheet' | 'owner'

export const pagesFor = ({
  includeOwnerPage,
}: {
  standalone?: boolean
  includeOwnerPage?: boolean
}): SheetPage[] => (includeOwnerPage === false ? ['field-sheet'] : ['field-sheet', 'owner'])

export type FieldSheetDocumentProps = {
  well: IWell
  contacts: IContact[]
  assets: BaseRecord[]
  observations: readonly Partial<IObservation>[]
  sensorDeployments?: SensorDeploymentRow[]
  hydrographImage?: string | null
  sampleMethodsBySampleId?: Record<number, string>
  sampleContactsBySampleId?: Record<string, IContact | null | undefined>
  includeConfidentialContacts?: boolean
  standalone?: boolean
  includeOwnerPage?: boolean
  qrDataUrl?: string | null
  mapsQrDataUrl?: string | null
  fieldStaffContact?: IContact
  yearSpan?: string
  printedAt?: Date
}

export const FieldSheetDocument = ({
  well,
  contacts,
  assets,
  observations,
  sensorDeployments = [],
  hydrographImage,
  sampleMethodsBySampleId = {},
  sampleContactsBySampleId,
  includeConfidentialContacts = false,
  standalone = true,
  includeOwnerPage = true,
  qrDataUrl,
  mapsQrDataUrl,
  fieldStaffContact,
  yearSpan,
  printedAt,
}: FieldSheetDocumentProps) => {
  const model = buildFieldSheetModel({
    well,
    contacts,
    assets,
    observations,
    sensorDeployments,
    sampleMethodsBySampleId,
    sampleContactsBySampleId,
    includeConfidentialContacts,
    fieldStaffContact,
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
