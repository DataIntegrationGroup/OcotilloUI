import { pdf } from '@react-pdf/renderer'
import {
  BaseRecord,
  useDataProvider,
  useGo,
  useNotification,
} from '@refinedev/core'
import { DownloadIcon, EyeIcon } from 'lucide-react'
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router'
import { FieldSheetDocument } from '@/components'
import {
  buildWeaverQrDataUrl,
  buildWellMapsQrDataUrl,
} from '@/components/pdf/chemistry/wellQrCode'
import {
  CHEMISTRY_REPORT_DEFAULT_SECTIONS,
  downloadWaterMonitoringReport,
} from '@/components/pdf/chemistry'
import { Button } from '@/components/ui/button'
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
import { Checkbox } from '@/components/ui/checkbox'
import { useAccessCapabilities, useWellWaterMonitoringReport } from '@/hooks'
import { IContact, IObservation, IWell } from '@/interfaces/ocotillo'
import { buildPdfFilename, SensorDeploymentRow } from '@/utils'
import { fetchSampleMaps } from '@/pages/ocotillo/thing/useSampleMaps'
import { useWellDetails } from '@/hooks/useWellDetails'
import {
  buildWellCompilationModel,
  observationHistoryQuery,
} from '@/hooks/useWellCompilationData'
import {
  hydrographImageOf,
  useHydrographPdf,
} from '@/components/pdf/fieldCompilation/hydrographPdf'

const EMPTY_SAMPLE_MAPS = {
  sampleMethodsBySampleId: {} as Record<number, string>,
  staffBySampleId: {} as Record<number, string>,
}

/** The kinds of PDF the well details page can produce. */
export type WellReportType = 'field-sheet' | 'chemistry-report'

const REPORT_TYPE_LABELS: Record<WellReportType, string> = {
  'field-sheet': 'Field sheet',
  'chemistry-report': 'Water Monitoring Report',
}

type WellPDFActionsButtonProps = {
  isPreviewLoading: boolean
  isDownloadLoading: boolean
  well: IWell
  /**
   * Fallback rows only, used when the well details (field events) are not
   * loaded yet; the sheet otherwise prints the compilation adapter's rows.
   */
  observations: readonly Partial<Omit<IObservation, 'created_at'>>[]
  assets: BaseRecord[]
  contacts: IContact[]
  sensorDeployments?: SensorDeploymentRow[]
  hydrographImage?: string | null
}

export const WellPDFActionsButton = ({
  isPreviewLoading,
  isDownloadLoading,
  well,
  observations,
  assets,
  contacts,
  sensorDeployments = [],
  hydrographImage,
}: WellPDFActionsButtonProps) => {
  const go = useGo()
  const { id } = useParams()
  const { open: notify } = useNotification()
  const {
    isLoading: isPermissionsLoading,
    canViewConfidential,
    canViewAmp,
    canEditAmp,
  } = useAccessCapabilities()

  const [selectedReportType, setSelectedReportType] =
    useState<WellReportType>('field-sheet')
  const [isGenerating, setIsGenerating] = useState(false)
  // Owner leave-behind is opt-in: starts Off, matching the preview and the
  // batch dialog (the ruling default; the checkbox turns it On).
  const [includeOwnerPage, setIncludeOwnerPage] = useState(false)
  const dataProvider = useDataProvider()
  const queryClient = useQueryClient()
  // Field events for the printed rows: the same cached details query the
  // well page itself renders from.
  const { data: wellDetails } = useWellDetails(well?.id)
  // Page-2 hydrograph: the shared awaited builder (no chart surface here).
  const hydrograph = useHydrographPdf()

  // Each report carries its own gates. The field-sheet preview follows the
  // resource policy (`ocotillo.thing-well-pdf-preview`, now `viewerRoles` —
  // BDMS-1636): anyone who can view AMP wells may preview it. Previews follow
  // their route's access policy, but chemistry-report stays editor-only.
  // The field-sheet download is not AMP-edit gated (ruling F, BDMS-1636):
  // anyone who can view AMP wells may download it, and confidential contacts
  // stay behind `canViewConfidential` inside the sheet.
  const canPreviewFieldSheet = canViewAmp
  const canDownloadFieldSheet = canViewAmp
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
    // Only worth asking once the report is on offer at all.
    enabled: canProduceChemistryReport,
  })

  // A well with nothing on file has no report to give, so the option is shown
  // greyed out rather than handing back an empty PDF. It stays selectable while
  // the lookup is in flight, since the actions already wait on the year.
  const isChemistryUnavailable = !isChemistryLoading && !hasChemistry

  // Covers the gap where the option was picked before the lookup came back
  // empty: the selection falls back instead of acting on a report that is no
  // longer on offer.
  const reportType: WellReportType =
    selectedReportType === 'chemistry-report' &&
    (!canProduceChemistryReport || isChemistryUnavailable)
      ? 'field-sheet'
      : selectedReportType

  const isChemistry = reportType === 'chemistry-report'

  const canPreviewSelectedReport = isChemistry
    ? canProduceChemistryReport
    : canPreviewFieldSheet
  const canDownloadSelectedReport = isChemistry
    ? canProduceChemistryReport
    : canDownloadFieldSheet

  // Waiting on the year is the one thing that has to hold the actions back,
  // since acting early would report on the wrong one.
  const isChemistryYearPending = isChemistry && isChemistryLoading

  const previewDisabled =
    isPreviewLoading ||
    isPermissionsLoading ||
    !canPreviewSelectedReport ||
    isChemistryYearPending

  const downloadDisabled =
    isDownloadLoading ||
    isPermissionsLoading ||
    !canDownloadSelectedReport ||
    isGenerating ||
    isChemistryYearPending

  const handlePreview = () => {
    if (isChemistry) {
      // The chemistry exporter already renders a full preview; hand it the
      // well and year so it opens on this report rather than an empty picker.
      go({
        to: '/ocotillo/chemistry-report',
        query: { thing_id: id, year: reportYear },
        type: 'push',
      })
      return
    }

    go({ to: `/ocotillo/well/pdf-preview/${id}`, type: 'push' })
  }

  const handleDownloadFieldSheet = async () => {
    const filename = buildPdfFilename(well)
    // Same value the page-2 URL line prints (buildWeaverLocationUrl(well.name)).
    // Page 1: Google Maps at the well coordinates; page 2: Weaver well page.
    // Rows / status / chart series / year span: the compilation adapter, as
    // in the preview and the batch export. Full history comes from the shared
    // query cache; a failed history fetch leaves the chart and span empty but
    // never blocks the download.
    const ocotillo = dataProvider('ocotillo')
    const history = await queryClient
      .fetchQuery(observationHistoryQuery(ocotillo as any, well.id))
      .catch(() => [])
    const model = buildWellCompilationModel({
      well,
      fieldEvents: wellDetails?.field_events,
      history,
    })
    const rows = wellDetails ? model.rows : observations

    // Method / Staff: the same sample lookup the preview makes; a failed
    // lookup prints those cells blank rather than blocking the download.
    // Hydrograph: an explicit image wins, else the shared awaited builder.
    const [qrDataUrl, mapsQrDataUrl, sampleMaps, pageTwoHydrograph] =
      await Promise.all([
        buildWeaverQrDataUrl(well.name).then((url) => url ?? undefined),
        buildWellMapsQrDataUrl(well),
        (async () => fetchSampleMaps(ocotillo, rows))().catch(
          () => EMPTY_SAMPLE_MAPS
        ),
        hydrographImage
          ? Promise.resolve(hydrographImage)
          : hydrograph.build(model.chartSeries).then(hydrographImageOf),
      ])

    const blob = await pdf(
      <FieldSheetDocument
        well={well}
        assets={assets}
        contacts={contacts}
        observations={rows}
        yearSpan={model.yearSpan}
        sensorDeployments={sensorDeployments}
        includeConfidentialContacts={canViewConfidential}
        hydrographImage={pageTwoHydrograph}
        sampleMethodsBySampleId={sampleMaps.sampleMethodsBySampleId}
        staffBySampleId={sampleMaps.staffBySampleId}
        qrDataUrl={qrDataUrl}
        mapsQrDataUrl={mapsQrDataUrl}
        includeOwnerPage={includeOwnerPage}
      />
    ).toBlob()

    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename.endsWith('.pdf') ? filename : `${filename}.pdf`
    a.click()
    URL.revokeObjectURL(url)

    return a.download
  }

  const handleDownloadChemistryReport = async (year: number) => {
    const elevationFt = (
      well?.current_location?.properties as
        | { elevation?: number | null }
        | undefined
    )?.elevation

    // Not named `observations`: the component already takes a prop by that
    // name, holding the field sheet's observations rather than chemistry.
    // The well page generates with the report's default sections, so a
    // section switched off there is not worth its requests. The exporter,
    // where any of them can be switched back on, fetches its own.
    const [chemistry, standards, waterLevels, continuous] = await Promise.all([
      // The whole chemistry record; the year scopes the water levels only.
      fetchObservations(),
      fetchStandards(),
      CHEMISTRY_REPORT_DEFAULT_SECTIONS.waterLevels
        ? fetchWaterLevels(year, { elevationFt })
        : [],
      CHEMISTRY_REPORT_DEFAULT_SECTIONS.continuousMonitoring
        ? fetchContinuous(year)
        : null,
    ])

    return downloadWaterMonitoringReport({
      well,
      contacts,
      observations: chemistry,
      standards,
      waterLevels,
      continuous,
      year,
    })
  }

  const handleDownload = async () => {
    if (!well?.id || downloadDisabled) return

    try {
      setIsGenerating(true)
      const filename = isChemistry
        ? await handleDownloadChemistryReport(reportYear)
        : await handleDownloadFieldSheet()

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
      setIsGenerating(false)
    }
  }

  const downloadTooltip = isGenerating
    ? 'Generating…'
    : isChemistry
      ? // The chemistry is the whole record; the year is the water levels'.
        `Download water monitoring report, with ${reportYear} water levels`
      : 'Download field sheet'

  return (
    <>
    <div className="inline-flex items-stretch rounded-lg border border-border bg-background overflow-hidden shadow-xs">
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
          {/* Wrapped so the tooltip still explains the button while it is
              disabled — a disabled button emits no pointer events. */}
          <span className="inline-flex">
            <Button
              variant="ghost"
              size="sm"
              className="rounded-none border-0 px-2.5 shadow-none"
              disabled={downloadDisabled}
              onClick={() => handleDownload()}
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
      {isChemistry ? null : (
        <label
          htmlFor="well-owner-sheet"
          className="inline-flex items-center gap-1.5 mt-1 ml-1 text-xs text-muted-foreground cursor-pointer"
        >
          <Checkbox
            checked={includeOwnerPage}
            onCheckedChange={(v) => setIncludeOwnerPage(v === true)}
            id="well-owner-sheet"
            className="size-3.5"
          />
          <span>Include owner sheet</span>
        </label>
      )}
    {hydrograph.element}
    </>
  )
}
