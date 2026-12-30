import { useGo, useNotification } from '@refinedev/core'
import { DownloadIcon, EyeIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import {
  CHEMISTRY_REPORT_DEFAULT_SECTIONS,
  downloadWaterMonitoringReport,
} from '@/components/pdf/chemistry'
import { buildFieldSheetHtmlDocument } from '@/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument'
import {
  downloadPdfBytes,
  renderHtmlToPdf,
} from '@/components/pdf/forme/renderer'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { useAccessCapabilities, useWellWaterMonitoringReport } from '@/hooks'
import type { WellCompilationSnapshot } from '@/hooks/useWellCompilationData'
import { buildWellFieldSheetHtmlArgs } from '@/hooks/useWellCompilationData'
import type { IWell } from '@/interfaces/ocotillo'
import { buildPdfFilename } from '@/utils'

export type WellReportType = 'field-sheet' | 'chemistry-report'

const DOWNLOAD_COOLDOWN_MS = 500

const REPORT_TYPE_LABELS: Record<WellReportType, string> = {
  'field-sheet': 'Field sheet',
  'chemistry-report': 'Water Monitoring Report',
}

export const WellPDFActionsButton = ({
  snapshot,
  onPdfActionsOpen,
}: {
  snapshot: WellCompilationSnapshot
  onPdfActionsOpen?: () => void
}) => {
  const go = useGo()
  const { id } = useParams()
  const { open: notify } = useNotification()
  const {
    isLoading: isPermissionsLoading,
    canViewConfidential,
    canEditAmp,
    canViewAmp,
  } = useAccessCapabilities()

  const [selectedReportType, setSelectedReportType] =
    useState<WellReportType>('field-sheet')
  const [includeOwnerPage, setIncludeOwnerPage] = useState(true)
  const [isGenerating, setIsGenerating] = useState(false)
  const [isReportOpened, setIsReportOpened] = useState(false)
  const downloadInFlight = useRef(false)
  const cooldownTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cooldownOption = useRef<string | null>(null)
  const optionsKey = `${includeOwnerPage}|${selectedReportType}`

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

  const markPdfActionsOpened = () => {
    setIsReportOpened(true)
    onPdfActionsOpen?.()
  }

  const well = snapshot.well
  const contacts = snapshot.contacts
  const canProduceFieldSheet = canViewAmp
  const canProduceChemistryReport = canEditAmp

  const {
    reportYear,
    hasChemistry,
    isLoading: isChemistryLoading,
    fetchObservations,
    fetchStandards,
    fetchWaterLevels,
    fetchContinuous,
  } = useWellWaterMonitoringReport({
    thingId: id,
    enabled: canProduceChemistryReport && isReportOpened,
  })

  const isChemistryUnavailable = !isChemistryLoading && !hasChemistry

  const reportType: WellReportType =
    selectedReportType === 'chemistry-report' &&
    (!canProduceChemistryReport || isChemistryUnavailable)
      ? 'field-sheet'
      : selectedReportType

  const isChemistry = reportType === 'chemistry-report'

  const canProduceSelectedReport = isChemistry
    ? canProduceChemistryReport
    : canProduceFieldSheet

  const isChemistryYearPending = isChemistry && isChemistryLoading

  const isSheetLoading = snapshot.isLoading

  const previewDisabled =
    isSheetLoading ||
    isPermissionsLoading ||
    !canProduceSelectedReport ||
    isChemistryYearPending ||
    !well?.id

  const downloadDisabled =
    isSheetLoading ||
    isPermissionsLoading ||
    !canProduceSelectedReport ||
    isGenerating ||
    isChemistryYearPending ||
    !well?.id

  const handlePreview = () => {
    if (isChemistry) {
      go({
        to: '/ocotillo/chemistry-report',
        query: { thing_id: id, year: reportYear },
        type: 'push',
      })
      return
    }

    go({
      to: `/ocotillo/well/pdf-preview/${id}`,
      query: { owner: includeOwnerPage ? undefined : 'off' },
      type: 'push',
    })
  }

  const handleDownloadFieldSheet = async (loadedWell: IWell) => {
    const filename = buildPdfFilename(loadedWell)
    const html = buildFieldSheetHtmlDocument(
      buildWellFieldSheetHtmlArgs(snapshot, {
        includeOwnerPage,
        includeConfidentialContacts: canViewConfidential,
        title: filename,
      })
    )
    const { pdf: pdfBytes } = await renderHtmlToPdf(html)
    return downloadPdfBytes(pdfBytes, filename)
  }

  const handleDownloadChemistryReport = async (loadedWell: IWell) => {
    const elevationFt = (
      loadedWell.current_location?.properties as
        | { elevation?: number | null }
        | undefined
    )?.elevation

    const [chemistry, standards, waterLevels, continuous] = await Promise.all([
      fetchObservations(),
      fetchStandards(),
      CHEMISTRY_REPORT_DEFAULT_SECTIONS.waterLevels
        ? fetchWaterLevels(reportYear, { elevationFt })
        : [],
      CHEMISTRY_REPORT_DEFAULT_SECTIONS.continuousMonitoring
        ? fetchContinuous(reportYear)
        : null,
    ])

    return downloadWaterMonitoringReport({
      well: loadedWell,
      contacts,
      observations: chemistry,
      standards,
      waterLevels,
      continuous,
      year: reportYear,
    })
  }

  const handleDownload = async () => {
    if (!well?.id || downloadInFlight.current) return
    downloadInFlight.current = true

    try {
      setIsGenerating(true)
      const filename = isChemistry
        ? await handleDownloadChemistryReport(well)
        : await handleDownloadFieldSheet(well)

      notify?.({
        message: isChemistry
          ? 'Water Monitoring Report generated'
          : 'PDF generated successfully',
        type: 'success',
        description: filename,
      })
    } catch (error) {
      console.error(error)
      notify?.({
        message: isChemistry
          ? 'Water Monitoring Report generation failed'
          : 'PDF Generation Failed',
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

  const downloadTooltip = isGenerating
    ? 'Generating…'
    : isChemistry
      ? `Download water monitoring report, with ${reportYear} water levels`
      : 'Download field sheet'

  return (
    <div
      className="inline-flex items-center rounded-md border bg-background shadow-sm"
      onPointerDownCapture={markPdfActionsOpened}
      onFocusCapture={markPdfActionsOpened}
    >
      <Select
        value={reportType}
        onValueChange={(value) =>
          setSelectedReportType(value as WellReportType)
        }
      >
        <SelectTrigger
          size="sm"
          className="w-[9.5rem] rounded-none border-0 text-[0.8rem] shadow-none"
          aria-label="Report type"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="field-sheet">
            {REPORT_TYPE_LABELS['field-sheet']}
          </SelectItem>
          {canProduceChemistryReport ? (
            <SelectItem
              value="chemistry-report"
              disabled={isChemistryUnavailable}
            >
              {isChemistryUnavailable
                ? `${REPORT_TYPE_LABELS['chemistry-report']} — no chemistry data`
                : REPORT_TYPE_LABELS['chemistry-report']}
            </SelectItem>
          ) : null}
        </SelectContent>
      </Select>
      <div className="w-px self-stretch bg-border shrink-0" />
      {!isChemistry ? (
        <>
          <label className="flex items-center gap-1.5 px-2.5 text-[0.8rem] cursor-pointer select-none">
            <Checkbox
              id="include-owner-sheet"
              checked={includeOwnerPage}
              onCheckedChange={(checked) =>
                setIncludeOwnerPage(Boolean(checked))
              }
              aria-label="Include owner sheet"
            />
            Include owner sheet
          </label>
          <div className="w-px self-stretch bg-border shrink-0" />
        </>
      ) : null}
      <Button
        variant="ghost"
        size="sm"
        className="rounded-none border-0 shadow-none"
        disabled={previewDisabled}
        onClick={handlePreview}
      >
        <EyeIcon />
        Preview PDF
      </Button>
      <div className="w-px self-stretch bg-border shrink-0" />
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex">
            <Button
              variant="ghost"
              size="sm"
              className="rounded-none border-0 px-2.5 shadow-none"
              disabled={downloadDisabled}
              onClick={handleDownload}
              aria-label={
                isGenerating
                  ? 'Generating PDF'
                  : `Download ${REPORT_TYPE_LABELS[reportType].toLowerCase()}`
              }
            >
              <DownloadIcon />
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent side="bottom">{downloadTooltip}</TooltipContent>
      </Tooltip>
    </div>
  )
}
