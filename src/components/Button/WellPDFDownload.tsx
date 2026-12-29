import { useNotification } from '@refinedev/core'
import { DownloadIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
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

const DOWNLOAD_COOLDOWN_MS = 500

export const WellPDFDownloadButton = ({
  snapshot,
  includeOwnerPage = true,
  disabled = false,
}: {
  snapshot: WellCompilationSnapshot
  includeOwnerPage?: boolean
  disabled?: boolean
}) => {
  const { open: notify } = useNotification()
  const {
    isLoading: isPermissionsLoading,
    canViewAmp,
    canViewConfidential,
  } = useAccessCapabilities()
  const [isGenerating, setIsGenerating] = useState(false)
  const downloadInFlight = useRef(false)
  const cooldownTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cooldownOption = useRef<string | null>(null)
  const optionsKey = String(includeOwnerPage)

  useEffect(
    () => () => {
      if (cooldownTimer.current) clearTimeout(cooldownTimer.current)
    },
    []
  )

  useEffect(() => {
    if (!cooldownTimer.current || cooldownOption.current === optionsKey) return
    clearTimeout(cooldownTimer.current)
    cooldownTimer.current = null
    cooldownOption.current = null
    downloadInFlight.current = false
    setIsGenerating(false)
  }, [optionsKey])

  const well = snapshot.well
  const buttonDisabled =
    disabled ||
    snapshot.isLoading ||
    isPermissionsLoading ||
    !canViewAmp ||
    isGenerating ||
    !well?.id

  const handleDownload = async () => {
    if (!well?.id || downloadInFlight.current) return
    downloadInFlight.current = true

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
      if (cooldownTimer.current) clearTimeout(cooldownTimer.current)
      cooldownOption.current = optionsKey
      cooldownTimer.current = setTimeout(() => {
        cooldownTimer.current = null
        cooldownOption.current = null
        downloadInFlight.current = false
        setIsGenerating(false)
      }, DOWNLOAD_COOLDOWN_MS)
    }
  }

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={buttonDisabled}
      onClick={handleDownload}
    >
      <DownloadIcon />
      {isGenerating ? 'Generating…' : 'Download PDF'}
    </Button>
  )
}
