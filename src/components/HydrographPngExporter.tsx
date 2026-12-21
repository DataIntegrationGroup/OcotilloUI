import { Box, useTheme } from '@mui/material'
import { useCallback, useEffect, useRef } from 'react'
import {
  Hydrograph,
  HydrographHandle,
} from '@/components/Hydrographs/Hydrograph'
import { IHydrographDatasource, IHydrographOptions } from '@/interfaces/st2'

export const HYDROGRAPH_EXPORT_WIDTH = 1110
export const HYDROGRAPH_EXPORT_HEIGHT = 456

export const HydrographPngExporter = ({
  datasource,
  options,
  refreshKey,
  visitYear,
  printMode = false,
  onPngReady,
  onError,
}: {
  datasource: IHydrographDatasource[]
  options?: IHydrographOptions
  refreshKey?: string | number // bump to force re-render/export
  visitYear?: number
  /** Opt in to the fixed-size print chart + settle-once export used by PDFs. */
  printMode?: boolean
  onPngReady: (pngDataUrl: string) => void
  onError?: (message: string) => void
}) => {
  const theme = useTheme()
  const hydrographRef = useRef<HydrographHandle>(null)
  const settled = useRef(false)
  const frame = useRef<number | null>(null)
  const onErrorRef = useRef(onError)
  onErrorRef.current = onError
  const width = printMode ? HYDROGRAPH_EXPORT_WIDTH : 900
  const height = printMode ? HYDROGRAPH_EXPORT_HEIGHT : 400

  const handleFinished = useCallback(() => {
    if (settled.current) return
    settled.current = true
    try {
      const png = hydrographRef.current?.toPngDataUrl({
        pixelRatio: 3,
        backgroundColor: theme.palette.background.paper,
      })
      if (png) onPngReady(png)
      else onErrorRef.current?.('chart painted but produced no image')
    } catch (error) {
      onErrorRef.current?.(
        error instanceof Error ? error.message : String(error)
      )
    }
  }, [onPngReady, theme])

  const handleChartReady = useCallback(
    (instance?: { on?: (event: string, handler: () => void) => void }) => {
      instance?.on?.('finished', handleFinished)
      if (frame.current != null) cancelAnimationFrame(frame.current)
      frame.current = requestAnimationFrame(() => {
        frame.current = null
        handleFinished()
      })
    },
    [handleFinished]
  )

  // Legacy interactive callers (e.g. the single-well preview) re-export when
  // the chart inputs change. PDF callers remount by key instead and settle
  // once through the print-mode path above.
  useEffect(() => {
    if (printMode || !datasource.length) return
    const timer = setTimeout(() => {
      try {
        const png = hydrographRef.current?.toPngDataUrl({
          pixelRatio: 3,
          backgroundColor: theme.palette.background.paper,
        })
        if (png) onPngReady(png)
      } catch (error) {
        onErrorRef.current?.(
          error instanceof Error ? error.message : String(error)
        )
      }
    }, 100)
    return () => clearTimeout(timer)
  }, [printMode, datasource, options, refreshKey, onPngReady, theme])

  useEffect(
    () => () => {
      if (frame.current != null) cancelAnimationFrame(frame.current)
    },
    []
  )

  return (
    // Off-screen render (still in DOM so canvas works)
    <Box
      sx={{
        position: 'absolute',
        left: -10000,
        top: 0,
        width,
        height,
        pointerEvents: 'none',
        opacity: 0,
        overflow: 'hidden',
      }}
    >
      <Hydrograph
        ref={hydrographRef}
        datasource={datasource}
        refresh={typeof refreshKey === 'number' ? refreshKey : 0}
        options={options}
        onChartReady={printMode ? handleChartReady : undefined}
        printMode={printMode}
        printVisitYear={visitYear}
        sx={{ width, height }}
      />
    </Box>
  )
}
