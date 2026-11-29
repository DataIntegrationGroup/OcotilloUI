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
   * Field Compilation Notes print theme (PDF page 2): no zoom slider, line
   * with hollow markers, last point red, rotated y title, mockup tokens.
   * Only the ECharts option changes; data and the screen path are untouched.
   */
  printMode?: boolean
}

/** Mockup tokens (field-notes-mockup.html `.hyd`), in canvas px at 2 px/pt. */
const PRINT = {
  ink: '#0f172a', // --fn-ink: axis titles
  accent: '#0f5786', // --fn-accent: line + hollow markers
  muted: '#64748b', // --fn-muted: tick labels
  divider: '#e2e8f0', // gridlines
  destructive: '#dc2626', // last reading
  paper: '#ffffff',
  scale: 2, // export box 1110x548 px for the 555x274 pt card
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
        const last = primary[primary.length - 1]
        return {
          animation: false,
          backgroundColor: PRINT.paper,
          dataset: chartData.dataset,
          series: [
            ...chartData.series.map((series) => ({
              ...series,
              type: 'line',
              showSymbol: true,
              symbol: 'circle',
              symbolSize: 4.4 * k,
              lineStyle: { color: PRINT.accent, width: 1.25 * k },
              itemStyle: {
                color: PRINT.paper,
                borderColor: PRINT.accent,
                borderWidth: 1 * k,
              },
            })),
            ...(last
              ? [
                  {
                    type: 'scatter',
                    name: 'Most recent',
                    data: [last],
                    symbol: 'circle',
                    symbolSize: 8.4 * k,
                    itemStyle: {
                      color: PRINT.destructive,
                      borderColor: PRINT.paper,
                      borderWidth: 1.2 * k,
                    },
                    z: 3,
                    clip: false,
                  },
                ]
              : []),
          ],
          grid: { left: 46 * k, right: 16 * k, top: 14 * k, bottom: 34 * k },
          dataZoom: [],
          xAxis: {
            type: 'time',
            max: xAxisMax,
            name: 'Year',
            nameLocation: 'middle',
            nameGap: 22 * k,
            nameTextStyle: {
              color: PRINT.ink,
              fontSize: 7.5 * k,
              fontWeight: 700,
            },
            axisLine: { lineStyle: { color: PRINT.muted, width: 0.75 * k } },
            axisTick: { lineStyle: { color: PRINT.muted } },
            axisLabel: { color: PRINT.muted, fontSize: 7 * k },
            splitLine: {
              show: true,
              lineStyle: { color: PRINT.divider, width: 0.5 * k },
            },
          },
          yAxis: {
            inverse: options?.invertYAxis ?? true,
            scale: true,
            // Mockup axis title; the field sheet never sets normalization /
            // elevation / compact, so the screen variants do not apply here.
            name: 'Depth to water below ground surface (ft) · shallower at top',
            nameLocation: 'middle',
            nameRotate: 90,
            nameGap: 32 * k,
            nameTextStyle: {
              color: PRINT.ink,
              fontSize: 7.5 * k,
              fontWeight: 700,
            },
            axisLine: {
              show: true,
              lineStyle: { color: PRINT.muted, width: 0.75 * k },
            },
            axisLabel: { color: PRINT.muted, fontSize: 7 * k },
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
