import { Box, useTheme } from '@mui/material'
import { useCallback, useEffect, useRef } from 'react'
import {
  Hydrograph,
  HydrographHandle,
} from '@/components/Hydrographs/Hydrograph'
import { IHydrographDatasource, IHydrographOptions } from '@/interfaces/st2'

/**
 * Off-screen chart → PNG. A missing image always means a real failure:
 * `onError` fires when the painted chart yields no PNG.
 *
 * Why not just `onEvents={{ finished }}`: echarts-for-react calls `setOption`
 * before `bindEvents` (node_modules/echarts-for-react/lib/core.js), and
 * Hydrograph's option sets `animation: false`, so a static chart dispatches its
 * only `finished` inside `setOption` — before any `onEvents` handler exists,
 * and nothing renders again to re-emit it. So the export happens in
 * `onChartReady`, which echarts-for-react calls after `setOption` (the canvas
 * is already painted) — on the next animation frame. `finished` is then bound
 * on the instance to cover later renders (resize, data zoom); both paths are
 * idempotent via `settled`.
 *
 * Drive it through `useHydrographPdf` (components/pdf/fieldCompilation/
 * hydrographPdf.ts) rather than mounting it directly.
 */
/**
 * Export box = the PDF card's aspect (s.hydImage 555x228 pt, mockup pass 8)
 * at 2 px/pt, so the PNG fills the card under objectFit 'contain' with no
 * letterbox bands. Print grid margins (Hydrograph printMode) leave a 166 pt
 * plot with the axis title above it and the Year label below.
 */
export const HYDROGRAPH_EXPORT_WIDTH = 1110
export const HYDROGRAPH_EXPORT_HEIGHT = 456

export const HydrographPngExporter = ({
  datasource,
  options,
  refreshKey,
  visitYear,
  onPngReady,
  onError,
}: {
  datasource: IHydrographDatasource[]
  options?: IHydrographOptions
  refreshKey?: string | number // bump to force re-render/export
  /** Year the sheet documents; the print axis keeps one empty band past it. */
  visitYear?: number
  onPngReady: (pngDataUrl: string) => void
  onError?: (message: string) => void
}) => {
  const theme = useTheme()
  const hydrographRef = useRef<HydrographHandle>(null)
  const settled = useRef(false)
  const frame = useRef<number | null>(null)

  /** Export once: first paint wins, later `finished` events are no-ops. */
  const handleFinished = useCallback(() => {
    if (settled.current) return
    settled.current = true
    try {
      const png = hydrographRef.current?.toPngDataUrl({
        pixelRatio: 3,
        backgroundColor: theme.palette.background.paper,
      })
      if (png) onPngReady(png)
      else onError?.('chart painted but produced no image')
    } catch (error) {
      onError?.(error instanceof Error ? error.message : String(error))
    }
  }, [onPngReady, onError, theme])

  /**
   * `setOption` has run, so the first paint is on the canvas. Export next
   * frame; keep `finished` for any later render of this instance.
   */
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
        width: HYDROGRAPH_EXPORT_WIDTH,
        height: HYDROGRAPH_EXPORT_HEIGHT,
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
        onChartReady={handleChartReady}
        printMode
        printVisitYear={visitYear}
        sx={{
          width: HYDROGRAPH_EXPORT_WIDTH,
          height: HYDROGRAPH_EXPORT_HEIGHT,
        }}
      />
    </Box>
  )
}
