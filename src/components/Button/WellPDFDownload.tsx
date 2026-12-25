import { useNotification } from '@refinedev/core'
import { DownloadIcon } from 'lucide-react'
import { useState } from 'react'
import { buildFieldSheetHtmlDocument } from '@/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument'
import {
  downloadPdfBytes,
  renderHtmlToPdf,
} from '@/components/pdf/forme/renderer'
import { Button } from '@/components/ui/button'
import { useAccessCapabilities } from '@/hooks'
import type { WellCompilationSnapshot } from '@/hooks/useWellCompilationData'
import { buildWellFieldSheetHtmlArgs } from '@/hooks/useWellCompilationData'
import { buildPdfFilename } from '@/utils'

export const WellPDFDownloadButton = ({
  snapshot,
  includeOwnerPage = true,
}: {
  snapshot: WellCompilationSnapshot
  includeOwnerPage?: boolean
}) => {
  const { open: notify } = useNotification()
  const {
    isLoading: isPermissionsLoading,
    canViewAmp,
    canViewConfidential,
  } = useAccessCapabilities()
  const [isGenerating, setIsGenerating] = useState(false)

  const well = snapshot.well
  const disabled =
    snapshot.isLoading ||
    isPermissionsLoading ||
    !canViewAmp ||
    isGenerating ||
    !well?.id

  const handleDownload = async () => {
    if (!well?.id) return

    try {
      setIsGenerating(true)
      const filename = buildPdfFilename(well)
      const html = buildFieldSheetHtmlDocument(
        buildWellFieldSheetHtmlArgs(snapshot, {
          includeOwnerPage,
          includeConfidentialContacts: canViewConfidential,
          title: filename,
        })
      )
      const { pdf } = await renderHtmlToPdf(html)
      const name = downloadPdfBytes(pdf, filename)

      notify?.({
        message: 'PDF generated successfully',
        type: 'success',
        description: name,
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
