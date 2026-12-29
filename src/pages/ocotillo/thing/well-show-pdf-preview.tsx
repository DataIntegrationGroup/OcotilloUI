import { Alert, Box, Button, LinearProgress, Skeleton } from '@mui/material'
import { Show } from '@refinedev/mui'
import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { WellShowTitle } from '@/components'
import { WellPDFDownloadButton } from '@/components/Button/WellPDFDownload'
import {
  OcotilloHeaderButtons,
  ocotilloCardHeaderProps,
} from '@/components/OcotilloPageHeader'
import { buildFieldSheetHtmlDocument } from '@/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument'
import {
  pdfBytesToBlob,
  renderHtmlToPdf,
} from '@/components/pdf/forme/renderer'
import { useAccessCapabilities, useWellCompilationData } from '@/hooks'
import { buildWellFieldSheetHtmlArgs } from '@/hooks/useWellCompilationData'
import { buildPdfFilename } from '@/utils'
import { ReportRail } from './components/ReportRail'

export const WellShowPdfPreview = () => {
  const { id } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const includeOwnerPage = searchParams.get('owner') !== 'off'
  const setIncludeOwnerPage = (value: boolean) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value) next.delete('owner')
        else next.set('owner', 'off')
        return next
      },
      { replace: true }
    )
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const { canViewConfidential, isLoading: isPermissionsLoading } =
    useAccessCapabilities()

  const snapshot = useWellCompilationData(id)
  const viewWell = snapshot.well
  const isLoading = snapshot.isLoading

  const progress = previewUrl ? 100 : Math.min(snapshot.progress, 90)
  const retry = () => {
    if (!viewWell) void snapshot.refetch?.()
    setAttempt((n) => n + 1)
  }

  useEffect(() => {
    if (isLoading || isPermissionsLoading) return
    void attempt
    let cancelled = false
    let objectUrl: string | null = null
    const run = async () => {
      setError(null)
      if (!viewWell) {
        setError('This well could not be loaded.')
        return
      }
      try {
        const html = buildFieldSheetHtmlDocument(
          buildWellFieldSheetHtmlArgs(snapshot, {
            includeOwnerPage,
            includeConfidentialContacts: canViewConfidential,
            title: buildPdfFilename(viewWell),
          })
        )
        const { pdf } = await renderHtmlToPdf(html)
        if (cancelled) return
        objectUrl = URL.createObjectURL(pdfBytesToBlob(pdf))
        setPreviewUrl(objectUrl)
      } catch (e) {
        console.error(e)
        if (!cancelled) setError('The PDF could not be generated.')
      }
    }
    run()
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
      setPreviewUrl(null)
    }
  }, [
    isLoading,
    isPermissionsLoading,
    snapshot,
    viewWell,
    canViewConfidential,
    includeOwnerPage,
    attempt,
  ])

  return (
    <Show
      resource="thing-well"
      recordItemId={id}
      goBack={false}
      breadcrumb={false}
      wrapperProps={{
        elevation: 0,
        sx: {
          bgcolor: 'background.wrapper',
          boxShadow: 'none',
          borderRadius: 1,
          padding: 0,
        },
      }}
      title={
        viewWell ? (
          <WellShowTitle well={viewWell} isLoading={isLoading} />
        ) : undefined
      }
      headerProps={ocotilloCardHeaderProps}
      contentProps={{ sx: { pt: 1 } }}
      headerButtons={() => (
        <OcotilloHeaderButtons className="flex items-center gap-0">
          <WellPDFDownloadButton
            snapshot={snapshot}
            includeOwnerPage={includeOwnerPage}
            disabled={Boolean(error)}
          />
        </OcotilloHeaderButtons>
      )}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: 2,
          width: '100%',
        }}
      >
        <Box
          sx={{ flex: 1, minWidth: 0, height: '90vh', position: 'relative' }}
        >
          {error ? (
            <Box
              sx={{
                position: 'absolute',
                inset: 0,
                zIndex: 2,
                bgcolor: 'background.paper',
                p: 2,
              }}
            >
              <Alert severity="error">{error}</Alert>
              <Button
                size="small"
                sx={{ mt: 1 }}
                onClick={retry}
              >
                Retry
              </Button>
            </Box>
          ) : !previewUrl ? (
            <Box
              sx={{
                position: 'absolute',
                inset: 0,
                zIndex: 2,
                bgcolor: 'background.paper',
              }}
            >
              <LinearProgress variant="determinate" value={progress} />
              <Skeleton variant="rectangular" height="100%" />
            </Box>
          ) : null}
          {previewUrl ? (
            <Box
              sx={{
                width: '100%',
                height: '100%',
              }}
            >
              <iframe
                title="Field Compilation Notes preview"
                src={previewUrl}
                style={{ width: '100%', height: '100%', border: 0 }}
              />
            </Box>
          ) : null}
        </Box>
        <ReportRail
          includeOwnerPage={includeOwnerPage}
          onToggleOwnerPage={setIncludeOwnerPage}
        />
      </Box>
    </Show>
  )
}
