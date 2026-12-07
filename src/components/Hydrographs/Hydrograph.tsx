import { Box, useTheme } from '@mui/material'
import ReactECharts from 'echarts-for-react'
import {
  CSSProperties,
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react'
import type {
  IHydrographDatasource,
  IHydrographOptions,
} from '@/interfaces/st2'
import { transform } from '@/utils'

export const ST2Hydrograph: React.FC<{
  datasource: IHydrographDatasource[]
  refresh: number
  options?: IHydrographOptions
}> = ({ datasource, refresh, options }) => {
  return (
    <Hydrograph datasource={datasource} refresh={refresh} options={options} />
  )
}

interface HydrographProps {
  datasource: IHydrographDatasource[]
  refresh?: number
  options?: IHydrographOptions
  onEvents?: any
  /**
   * Called by echarts-for-react after `setOption` has run (and after
   * `onEvents` are bound), with the live ECharts instance. The first paint is
   * already on the canvas at this point — the place to export a static chart
   * (`animation: false` below means its only `finished` fires inside
   * `setOption`, before any `onEvents` handler exists).
   */
  onChartReady?: (instance: any) => void
  sx?: object
  chartStyle?: CSSProperties
  /**
   * Field Compilation Notes print theme (PDF page 2): no zoom slider, mockup
   * tokens, whole-year axis. Series keep the type the datasource declares, so
   * a `scatter` series prints as one dot per manual visit with no line
   * between visits (mockup pass 9). Only the ECharts option changes; data and
   * the screen path are untouched.
   */
  printMode?: boolean
  /**
   * The year the sheet documents. The print axis keeps one empty band past it
   * (`visitYear + 1`), so the gap between the newest reading and this month's
   * entry stays visible — `lastReadingYear + 1` would clip that band whenever
   * the newest reading is from an earlier year.
   */
  printVisitYear?: number
}

/** Mockup tokens (field-notes-mockup.html `.hyd`), in canvas px at 2 px/pt. */
const PRINT = {
  ink: '#0f172a', // --fn-ink: axis titles
  accent: '#0f5786', // --fn-accent: line + hollow markers
  muted: '#64748b', // --fn-muted: tick labels
  divider: '#e2e8f0', // gridlines
  destructive: '#dc2626', // last reading
  paper: '#ffffff',
  plotFill: '#fbfcfd', // mockup `.hyd` plot rect
  scale: 2, // export box 1110x456 px for the 555x228 pt card (pass 8)
} as const

export type HydrographHandle = {
  toPngDataUrl: (opts?: {
    pixelRatio?: number
    backgroundColor?: string
  }) => string
}

export const Hydrograph = forwardRef<HydrographHandle, HydrographProps>(
  (
    {
      datasource,
      refresh,
      options,
      onEvents,
      onChartReady,
      sx,
      chartStyle,
      printMode = false,
      printVisitYear,
    },
    ref
  ) => {
    const theme = useTheme()
    const chartRef = useRef<ReactECharts>(null)

    const chartData = useMemo(() => {
      if (!datasource?.length)
        return { series: [], dataset: [], seriesNames: [] }

      const xtag = 'phenomenonTime'
      const ytag = 'result'

      const dataset = datasource.map((s, index) => {
        const ref = s.data[0]?.[ytag] ?? 0
        let offset = 0

        if (index > 0) {
          const prev = datasource[index - 1]
          const pref = prev.data[0]?.[ytag] ?? 0
          const diffs = prev.data.map((obs) => obs[ytag] - pref)
          offset = Math.max(...diffs) * 1.1
        }

        return {
          id: s.id.toString(),
          source: s.data.map((obs) => [
            new Date(obs[xtag]),
            Number(
              transform({
                value: obs[ytag],
                reference: ref,
                offset,
                options,
              }).toFixed(2)
            ),
          ]),
        }
      })

      const series = datasource.map((s) => ({
        type: s.style || 'line',
        symbol: 'circle',
        name: s.name,
        datasetId: s.id.toString(),
        clip: false,
      }))

      const seriesNames = datasource.map((d) => d.name)

      return { dataset, series, seriesNames }
    }, [datasource, options])

    const yaxisTitle = useMemo(() => {
      if (options?.useNormalization)
        return 'Normalized Depth To Water Below Ground Surface (ft)'
      if (options?.useElevation)
        return 'Groundwater Elevation Above Sea Level (ft)'
      if (options?.useCompact)
        return 'Compact Depth To Water Below Ground Surface (ft)'
      return 'Depth To Water Below Ground Surface (ft)'
    }, [options])

    const dataZoomRange = useMemo(() => {
      switch (options?.dataZoom) {
        case 'latest':
          return { start: 80, end: 100 }
        case 'earliest':
          return { start: 0, end: 20 }
        default:
          return { start: -1, end: 100 }
      }
    }, [options])

    const xAxisMax = useMemo(() => {
      const paddingPercent = options?.rightPaddingPercent ?? 0

      if (paddingPercent <= 0) return undefined

      return (value: { min: number; max: number }) => {
        const span = value.max - value.min

        if (!Number.isFinite(span) || span <= 0) {
          // fallback: add 1 day if there is only one point
          return value.max + 1000 * 60 * 60 * 24
        }

        return value.max + span * (paddingPercent / 100)
      }
    }, [options?.rightPaddingPercent])

    const chartOption = useMemo(() => {
      if (printMode) {
        const k = PRINT.scale
        const primary = chartData.dataset[0]?.source ?? []
        // Pass 8 / C27: axis frames Jan 1 of the first data year → ~60 d past
        // the newest reading. Year labels sit on Jan 1 bands (category axis).
        // The newest reading sits ≈2 mo inside the right edge with ~11 pt empty
        // plot beyond it — half-year padding at each end per mockup.
        const times = primary.map((row) => new Date(row[0] as Date).getTime())
        const values = primary
          .map((row) => Number(row[1]))
          .filter((v) => Number.isFinite(v))
        const hasData = times.length > 0 && values.length > 0
        const firstYear = hasData
          ? new Date(Math.min(...times)).getFullYear()
          : 0
        const lastYear = hasData
          ? new Date(Math.max(...times)).getFullYear()
          : 0
        const visitYear =
          printVisitYear && Number.isFinite(printVisitYear)
            ? printVisitYear
            : lastYear
        const frameEndYear = Math.max(lastYear + 1, visitYear + 1)
        const xMin = hasData ? new Date(firstYear, 0, 1).getTime() : undefined
        // C27: right edge at the month of the visit (~60 d pad), not Jan 1 of
        // frameEndYear which leaves a full empty year.
        const maxTime = hasData ? Math.max(...times) : 0
        const xMax = hasData ? maxTime + 60 * 24 * 60 * 60 * 1000 : undefined
        // Half a unit of margin beyond the rounded bounds: 37.6…39.71 prints
        // 37.0…40.5 in 0.5 steps, which is what the mockup's tick column shows.
        const step = 0.5
        const yMin = hasData
          ? Math.floor(Math.min(...values) / step) * step - step
          : undefined
        const yMax = hasData
          ? Math.ceil(Math.max(...values) / step) * step + step
          : undefined
        return {
          animation: false,
          backgroundColor: PRINT.paper,
          dataset: chartData.dataset,
          series: [
            // Pass 9: one dot per manual visit — the datasource's `scatter`
            // style survives into print (no line between visits). A line
            // series keeps its stroke; the newest reading is a normal dot.
            ...chartData.series.map((series) => {
              const scatter = series.type === 'scatter'
              return {
                ...series,
                showSymbol: true,
                symbol: 'circle',
                symbolSize: 4.4 * k,
                ...(scatter
                  ? {}
                  : { lineStyle: { color: PRINT.accent, width: 1.25 * k } }),
                itemStyle: {
                  color: PRINT.paper,
                  borderColor: PRINT.accent,
                  borderWidth: 1 * k,
                },
              }
            }),
          ],
          // Mockup `.hyd`: the plot is a bordered #fbfcfd card, so the frame
          // comes from the grid and the axes drop their own lines.
          grid: {
            left: 46 * k,
            right: 16 * k,
            top: 14 * k,
            bottom: 48 * k,
            show: true,
            backgroundColor: PRINT.plotFill,
            borderColor: PRINT.muted,
            borderWidth: 0.75 * k,
          },
          // Pass 8: the y title moves out of the rotated left margin and sits
          // above the plot, left edge on the grid, so the tick column is bare.
          graphic: [
            {
              type: 'text',
              left: 46 * k,
              top: 2 * k,
              silent: true,
              style: {
                text: 'Depth to water below ground surface (ft) · shallower at top',
                fill: PRINT.ink,
                fontSize: 7.5 * k,
                fontWeight: 700,
              },
            },
          ],
          dataZoom: [],
          xAxis: [
            {
              type: 'time',
              min: xMin,
              max: xMax,
              axisTick: { show: false },
              splitNumber: hasData ? frameEndYear - firstYear : 5,
              minInterval: 365 * 24 * 60 * 60 * 1000,
              // Year labels come from the category axis below, which centres each
              // one in its band (mockup `.hyd` x ticks sit mid-year, not on the
              // Jan 1 gridline).
              axisLabel: { show: false },
              splitLine: {
                show: true,
                lineStyle: { color: PRINT.divider, width: 0.5 * k },
              },
            },
            // Label-only twin: same grid, one category per year, boundaryGap
            // so each year sits in the middle of its band.
            {
              type: 'category',
              // One band per year through the visit year, so the empty band
              // past the newest reading keeps its year tick.
              data: hasData
                ? Array.from({ length: frameEndYear - firstYear }, (_, i) =>
                    String(firstYear + i)
                  )
                : [],
              boundaryGap: true,
              position: 'bottom',
              name: 'Year',
              nameLocation: 'middle',
              // Clear the label row: ECharts measures this from the axis line,
              // and the mockup's caption sits 12 pt under the year ticks.
              nameGap: 16 * k,
              nameTextStyle: {
                color: PRINT.ink,
                fontSize: 7.5 * k,
                fontWeight: 700,
              },
              axisLine: { show: false },
              axisTick: { show: false },
              splitLine: { show: false },
              axisLabel: {
                color: PRINT.muted,
                fontSize: 7 * k,
                hideOverlap: false,
              },
            },
          ],
          yAxis: {
            inverse: options?.invertYAxis ?? true,
            // The title lives in `graphic` above the plot (pass 8), so the
            // axis carries ticks only. Bounds are the rounded data range in
            // 0.5 steps; the field sheet never sets normalization / elevation
            // / compact, so the screen variants do not apply here.
            ...(hasData
              ? { min: yMin, max: yMax, interval: step, scale: false }
              : { scale: true }),
            axisLine: { show: false },
            axisLabel: {
              color: PRINT.muted,
              fontSize: 7 * k,
              formatter: (v: number) => v.toFixed(1),
            },
            splitLine: {
              show: true,
              lineStyle: { color: PRINT.divider, width: 0.5 * k },
            },
          },
        }
      }
      return {
        animation: false,
        dataset: chartData.dataset,
        series: chartData.series,
        toolbox: options?.showToolbox
          ? {
              feature: {
                dataZoom: [{ show: true }, { type: 'inside' }],
                restore: {},
                saveAsImage: {},
                dataView: { show: true },
                brush: { type: ['lineX', 'clear'] },
              },
            }
          : undefined,
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'cross', animation: false },
          backgroundColor: theme.palette.background.paper,
        },
        dataZoom: [
          { show: true, realtime: true, ...dataZoomRange },
          { type: 'inside', realtime: true, ...dataZoomRange },
        ],
        xAxis: {
          type: 'time',
          splitLine: { show: true },
          axisLabel: { color: theme.palette.text.secondary },
          max: xAxisMax,
        },
        yAxis: {
          inverse: options?.invertYAxis ?? true,
          name: yaxisTitle,
          nameLocation: 'center',
          nameGap: 50,
          scale: true,
          axisLabel: { color: theme.palette.text.secondary },
        },
        brush: { outOfBrush: { colorAlpha: 0.25 } },
        color: ['#0277BD', '#F57C00', '#2E7D32'],
      }
    }, [
      chartData,
      dataZoomRange,
      yaxisTitle,
      options,
      theme,
      printMode,
      printVisitYear,
      xAxisMax,
    ])

    useImperativeHandle(ref, () => ({
      toPngDataUrl: ({ pixelRatio = 3, backgroundColor } = {}) => {
        const inst = chartRef.current?.getEchartsInstance?.()
        if (!inst) return ''
        return inst.getDataURL({
          type: 'png',
          pixelRatio, // 2–4 is usually good for print
          backgroundColor: backgroundColor ?? theme.palette.background.paper,
          excludeComponents: ['toolbox'], // optional
        })
      },
    }))

    return (
      <Box component="div" sx={{ height: 400, ...sx }}>
        <ReactECharts
          ref={chartRef}
          key={refresh}
          option={chartOption}
          style={{ width: '100%', height: '100%', ...chartStyle }}
          onEvents={onEvents}
          onChartReady={onChartReady}
        />
      </Box>
    )
  }
)

Hydrograph.displayName = 'Hydrograph'
