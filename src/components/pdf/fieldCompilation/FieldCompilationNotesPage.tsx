import { useMemo } from 'react'
import type { BaseRecord } from '@refinedev/core'
import type { IContact, IObservation, IWell } from '@/interfaces/ocotillo'
import type { SensorDeploymentRow } from '@/utils'
import { formatAppDate, sanitizeContacts } from '@/utils'
import { usePrimaryAndSecondaryContact } from '@/hooks/usePrimaryAndSecondaryContact'
import { splitSiteNote } from './format'
import { PageFour } from './pages/PageFour'
import { PageOne } from './pages/PageOne'
import { PageThree } from './pages/PageThree'
import { PageTwo } from './pages/PageTwo'
import { lastMeasurementsRows, manualMeasurementRows } from './rows'

export const FieldCompilationNotesPage = ({
  well,
  contacts,
  assets,
  observations,
  sensorDeployments,
  hydrographImage,
  sampleMethodsBySampleId,
  includeConfidentialContacts,
}: {
  well: IWell
  contacts: IContact[]
  assets: BaseRecord[]
  observations: readonly Partial<IObservation>[]
  sensorDeployments: SensorDeploymentRow[]
  hydrographImage?: string | null
  sampleMethodsBySampleId: Record<number, string>
  includeConfidentialContacts: boolean
}) => {
  const visibleContacts = useMemo(
    () => sanitizeContacts(contacts, includeConfidentialContacts),
    [contacts, includeConfidentialContacts]
  )
  const { primaryContact, secondaryContact } =
    usePrimaryAndSecondaryContact(visibleContacts)
  const measurements = useMemo(
    () => lastMeasurementsRows(observations, sampleMethodsBySampleId),
    [observations, sampleMethodsBySampleId]
  )
  const manualMeasurements = useMemo(
    () => manualMeasurementRows(observations),
    [observations]
  )
  const imageAssets = useMemo(
    () =>
      assets
        .filter(
          (asset: any) =>
            asset?.signed_url &&
            typeof asset?.mime_type === 'string' &&
            asset.mime_type.startsWith('image/')
        )
        .slice(0, 3),
    [assets]
  )
  const { easting, northing } =
    well.current_location?.properties?.utm_coordinates ?? {}
  const exportDate = formatAppDate(new Date().toISOString())
  const siteNoteItems = [...(well.site_notes ?? well.notes ?? [])]
    .filter(Boolean)
    .map((note) => ({
      parsed: splitSiteNote(note?.content),
      createdAt: note?.created_at ? new Date(note.created_at).getTime() : 0,
    }))
    .filter(
      (
        value
      ): value is {
        parsed: { date: string; note: string; sortDate: number | null }
        createdAt: number
      } => Boolean(value.parsed)
    )
    .sort((a, b) => {
      const aTime = a.parsed.sortDate ?? a.createdAt
      const bTime = b.parsed.sortDate ?? b.createdAt
      return bTime - aTime
    })
    .map((value) => ({
      date: value.parsed.date,
      note: value.parsed.note,
    }))
    .slice(0, 2)

  return (
    <>
      <PageOne
        exportDate={exportDate}
        well={well}
        easting={easting}
        northing={northing}
        primaryContact={primaryContact}
        secondaryContact={secondaryContact}
        measurements={measurements}
        sensorDeployments={sensorDeployments}
        siteNoteItems={siteNoteItems}
        imageAssets={imageAssets}
      />
      <PageTwo exportDate={exportDate} well={well} />
      <PageThree
        exportDate={exportDate}
        well={well}
        hydrographImage={hydrographImage}
        manualMeasurements={manualMeasurements}
      />
      <PageFour exportDate={exportDate} />
    </>
  )
}
