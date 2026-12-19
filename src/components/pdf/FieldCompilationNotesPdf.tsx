import { Document } from '@react-pdf/renderer'
import type { BaseRecord } from '@refinedev/core'
import type { IContact, IObservation, IWell } from '@/interfaces/ocotillo'
import type { SensorDeploymentRow } from '@/utils/SensorDeploymentRows'
import { buildPdfFilename } from '@/utils/BuildPdfFilename'
import { buildFieldSheetModel } from './fieldCompilation/model/buildFieldSheetModel'
import { FieldSheetPage1 } from './fieldCompilation/pages/FieldSheetPage1'

export const FieldCompilationNotesPdf = ({
  well,
  contacts,
  assets,
  observations,
  sensorDeployments = [],
  hydrographImage: _hydrographImage,
  sampleMethodsBySampleId = {},
  sampleContactsBySampleId,
  includeConfidentialContacts = false,
  standalone = true,
  printedAt,
  mapsQrDataUrl,
}: {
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
  printedAt?: Date
  mapsQrDataUrl?: string | null
}) => {
  const model = buildFieldSheetModel({
    well,
    contacts,
    assets,
    observations,
    sensorDeployments,
    sampleMethodsBySampleId,
    sampleContactsBySampleId,
    includeConfidentialContacts,
    printedAt,
  })

  const page = <FieldSheetPage1 well={well} model={model} mapsQrDataUrl={mapsQrDataUrl} />

  if (!standalone) return page

  return (
    <Document
      title={buildPdfFilename(well)}
      subject="Field Compilation Notes"
      author="Ocotillo UI"
    >
      {page}
    </Document>
  )
}
