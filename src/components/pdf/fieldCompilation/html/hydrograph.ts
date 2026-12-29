import * as echarts from 'echarts'
import { transform } from '@/utils/Transform'
import type { IHydrographDatasource, IHydrographOptions } from '@/interfaces/st2'
import { buildFieldSheetHydrographOptions } from '@/pages/ocotillo/thing/hydrographDatasource'
import type { IPdfOptions } from '@/interfaces'
import { PDF_DEFAULT_VALUES } from '@/config'

export const HYDROGRAPH_EXPORT_WIDTH = 1110
export const HYDROGRAPH_EXPORT_HEIGHT = 456

const PRINT = {
  ink: '#0f172a',
  accent: '#0f5786',
  muted: '#64748b',
  divider: '#e2e8f0',
  paper: '#ffffff',
  plotFill: '#fbfcfd',
  scale: 2,
} as const

const CHART_FONT = 'Public Sans, sans-serif'

export const fieldSheetOptions = (): IHydrographOptions =>
  buildFieldSheetHydrographOptions(
    PDF_DEFAULT_VALUES as IPdfOptions & Partial<IHydrographOptions>
  )

const chartChartData = (
  datasource: IHydrographDatasource[],
  options?: IHydrographOptions
) => {
  if (!datasource?.length) return { series: [] as any[], dataset: [] as any[] }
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
  return { dataset, series }
}

export const buildPrintChartOption = (
  datasource: IHydrographDatasource[],
  options?: IHydrographOptions,
  visitYear?: number
): Record<string, unknown> | null => {
  const k = PRINT.scale
  const { dataset, series } = chartChartData(datasource, options)
  const primary = dataset[0]?.source ?? []
  const times = primary.map((row: any[]) => new Date(row[0] as Date).getTime())
  const values = primary
    .map((row: any[]) => Number(row[1]))
    .filter((v: number) => Number.isFinite(v))
  const hasData = times.length > 0 && values.length > 0
  if (!hasData) return null

  const firstYear = new Date(Math.min(...times)).getFullYear()
  const lastYear = new Date(Math.max(...times)).getFullYear()
  const resolvedVisitYear =
    visitYear && Number.isFinite(visitYear) ? visitYear : lastYear
  // One whole empty calendar-year band at the right edge for the hydrographer's
  // fresh reading: end at Jan 1 after max(last reading year, visit year).
  const frameEndYear = Math.max(lastYear + 2, resolvedVisitYear + 1)
  const xMin = new Date(firstYear, 0, 1).getTime()
  const xMax = new Date(frameEndYear, 0, 1).getTime()
  const step = 0.5
  const yMin = Math.floor(Math.min(...values) / step) * step - step
  const yMax = Math.ceil(Math.max(...values) / step) * step + step

  return {
    animation: false,
    backgroundColor: PRINT.paper,
    textStyle: { fontFamily: CHART_FONT },
    dataset,
    series: series.map((s) => {
      const scatter = s.type === 'scatter'
      return {
        ...s,
        showSymbol: true,
        symbol: 'circle',
        symbolSize: 4.4 * k,
        ...(scatter ? {} : { lineStyle: { color: PRINT.accent, width: 1.25 * k } }),
        itemStyle: {
          color: PRINT.paper,
          borderColor: PRINT.accent,
          borderWidth: 1 * k,
        },
      }
    }),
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
          fontFamily: CHART_FONT,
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
        splitNumber: frameEndYear - firstYear,
        minInterval: 365 * 24 * 60 * 60 * 1000,
        axisLabel: { show: false },
        splitLine: {
          show: true,
          lineStyle: { color: PRINT.divider, width: 0.5 * k },
        },
      },
      {
        type: 'category',
        data: Array.from(
          { length: frameEndYear - firstYear },
          (_, i) => String(firstYear + i)
        ),
        boundaryGap: true,
        position: 'bottom',
        name: 'Year',
        nameLocation: 'middle',
        nameGap: 16 * k,
        nameTextStyle: {
          color: PRINT.ink,
          fontSize: 7.5 * k,
          fontWeight: 700,
          fontFamily: CHART_FONT,
        },
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: {
          color: PRINT.muted,
          fontSize: 7 * k,
          hideOverlap: false,
          fontFamily: CHART_FONT,
        },
      },
    ],
    yAxis: {
      inverse: options?.invertYAxis ?? true,
      min: yMin,
      max: yMax,
      interval: step,
      scale: false,
      axisLine: { show: false },
      axisLabel: {
        color: PRINT.muted,
        fontSize: 7 * k,
        formatter: (v: number) => v.toFixed(1),
        fontFamily: CHART_FONT,
      },
      splitLine: {
        show: true,
        lineStyle: { color: PRINT.divider, width: 0.5 * k },
      },
    },
  }
}

export const renderHydrographSvg = (option: Record<string, unknown>): string => {
  const chart = echarts.init(null as any, null as any, {
    renderer: 'svg',
    ssr: true,
    width: HYDROGRAPH_EXPORT_WIDTH,
    height: HYDROGRAPH_EXPORT_HEIGHT,
  })
  try {
    chart.setOption(option)
    return chart.renderToSVGString()
  } finally {
    chart.dispose()
  }
}

export const fieldSheetHydrographInlineSvg = (
  datasource: IHydrographDatasource[],
  visitYear?: number
): string | null => {
  const options = fieldSheetOptions()
  const resolved =
    visitYear && Number.isFinite(visitYear) ? visitYear : new Date().getFullYear()
  const option = buildPrintChartOption(datasource, options, resolved)
  if (!option) return null
  let svg = renderHydrographSvg(option)
  const chartWidth = 554.5
  const chartHeight = Number(
    ((chartWidth * HYDROGRAPH_EXPORT_HEIGHT) / HYDROGRAPH_EXPORT_WIDTH).toFixed(2)
  )
  svg = svg.replace(
    `width="${HYDROGRAPH_EXPORT_WIDTH}" height="${HYDROGRAPH_EXPORT_HEIGHT}"`,
    `width="${chartWidth}pt" height="${chartHeight}pt"`
  )
  const alt = `Compiled hydrograph: depth to water versus time through ${resolved}`
  const openTagEnd = svg.indexOf('>')
  svg = `${svg.slice(0, openTagEnd + 1)}<title>${alt}</title>${svg.slice(openTagEnd + 1)}`
  return `<div class="hydChart">${svg}</div>`
}
