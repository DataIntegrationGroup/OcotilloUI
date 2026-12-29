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
  onChartReady?: (instance: any) => void
  sx?: object
  chartStyle?: CSSProperties
  printMode?: boolean
  printVisitYear?: number
}

const PRINT = {
  ink: '#0f172a',
  accent: '#0f5786',
  muted: '#64748b',
  divider: '#e2e8f0',
  destructive: '#dc2626',
  paper: '#ffffff',
  plotFill: '#fbfcfd',
  scale: 2,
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
        // The last calendar-year band stays empty for the hydrographer's fresh
        // reading: end at Jan 1 after max(last reading year, visit year), matching
        // the mockup's empty 2026 band.
        const frameEndYear = Math.max(lastYear + 2, visitYear + 1)
        const xMin = hasData ? new Date(firstYear, 0, 1).getTime() : undefined
        const xMax = hasData ? new Date(frameEndYear, 0, 1).getTime() : undefined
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
          grid: {
            left: 46 * k,
            right: 16 * k,
            top: 28 * k,
            bottom: 34 * k,
            show: true,
            backgroundColor: PRINT.plotFill,
            borderColor: PRINT.muted,
            borderWidth: 0.75 * k,
          },
          graphic: [
            {
              type: 'text',
              left: 46 * k,
              top: 3 * k,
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
              axisLabel: { show: false },
              splitLine: {
                show: true,
                lineStyle: { color: PRINT.divider, width: 0.5 * k },
              },
            },
            {
              type: 'category',
              data: hasData
                ? Array.from({ length: frameEndYear - firstYear }, (_, i) =>
                    String(firstYear + i)
                  )
                : [],
              boundaryGap: true,
              position: 'bottom',
              name: 'Year',
              nameLocation: 'middle',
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
