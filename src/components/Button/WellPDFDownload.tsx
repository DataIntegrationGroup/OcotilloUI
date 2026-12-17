import { pdf } from '@react-pdf/renderer'
import { BaseRecord, useNotification } from '@refinedev/core'
import { DownloadIcon } from 'lucide-react'
import { useState } from 'react'
import { FieldSheetDocument } from '@/components'
import {
  buildWeaverQrDataUrl,
  buildWellMapsQrDataUrl,
} from '@/components/pdf/chemistry/wellQrCode'
import { Button } from '@/components/ui/button'
import { useAccessCapabilities } from '@/hooks'
import { IContact, IObservation, IWell } from '@/interfaces/ocotillo'
import { buildPdfFilename, SensorDeploymentRow } from '@/utils'

export const WellPDFDownloadButton = ({
  well,
  isLoading,
  observations,
  assets,
  contacts,
  sensorDeployments = [],
  hydrographImage,
  includeOwnerPage = false,
  sampleMethodsBySampleId,
  staffBySampleId,
  yearSpan,
}: {
  well: IWell
  isLoading: boolean
  observations: readonly Partial<Omit<IObservation, 'created_at'>>[]
  assets: BaseRecord[]
  contacts: IContact[]
  sensorDeployments?: SensorDeploymentRow[]
  hydrographImage?: string | null
  /** Page 2 (owner leave-behind) — opt-in; off by default (the preview passes its toggle). */
  includeOwnerPage?: boolean
  /** Last Measurements · Method / Staff (useSampleMaps.fetchSampleMaps). */
  sampleMethodsBySampleId?: Record<number, string>
  staffBySampleId?: Record<number, string>
  /** Chart-title year span from the full history (same as the preview sheet). */
  yearSpan?: string
}) => {
  const { open: notify } = useNotification()
  // Printing a sheet is not an edit: no AMP-editor gate. The confidential-
  // contacts flag still decides what the sheet may show.
  const { isLoading: isPermissionsLoading, canViewConfidential } =
    useAccessCapabilities()

  const [isGenerating, setIsGenerating] = useState(false)

  const id = well?.id

  const disabled = !id || isLoading || isPermissionsLoading || isGenerating

  const handleDownload = async () => {
    if (!id) return

    try {
      setIsGenerating(true)
      const filename = buildPdfFilename(well)
      // Same value the page-2 URL line prints (buildWeaverLocationUrl(well.name)).
      // Page 1: Google Maps at the well coordinates; page 2: Weaver well page.
      const [qrDataUrl, mapsQrDataUrl] = await Promise.all([
        buildWeaverQrDataUrl(well.name).then((url) => url ?? undefined),
        buildWellMapsQrDataUrl(well),
      ])

      const blob = await pdf(
        <FieldSheetDocument
          well={well}
          assets={assets}
          contacts={contacts}
          observations={observations}
          sensorDeployments={sensorDeployments}
          includeConfidentialContacts={canViewConfidential}
          hydrographImage={hydrographImage}
          qrDataUrl={qrDataUrl}
          mapsQrDataUrl={mapsQrDataUrl}
          includeOwnerPage={includeOwnerPage}
          sampleMethodsBySampleId={sampleMethodsBySampleId}
          staffBySampleId={staffBySampleId}
          yearSpan={yearSpan}
        />
      ).toBlob()

      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename.endsWith('.pdf') ? filename : `${filename}.pdf`
      a.click()
      URL.revokeObjectURL(url)

      notify?.({
        message: 'PDF generated successfully',
        type: 'success',
        description: a.download,
      })
    } catch (error) {
      console.error(error)
      notify?.({
        message: 'PDF Generation Failed',
        type: 'error',
      })
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={disabled}
      onClick={handleDownload}
    >
      <DownloadIcon />
      {isGenerating ? 'Generating…' : 'Download PDF'}
    </Button>
  )
}
