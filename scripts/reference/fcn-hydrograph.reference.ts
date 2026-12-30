/**
 * Pure-TS port of the page-2 hydrograph chart for the HTML twin (BDMS-1635 R10; ADA twin pipeline ported from reference cc6d7014).
 *
 * The react-pdf path builds the chart through React `HydrographPngExporter`
 * (canvas + echarts-for-react), which needs a DOM that vite-node lacks — so
 * live mode printed "Hydrograph unavailable". Here the SAME data/axis/date-
 * window logic from `src/components/Hydrographs/Hydrograph.tsx` (`printMode`)
 * is ported to pure TS and rendered with ECharts' headless SVG SSR mode
 * (echarts 5.6, `init(null, ..., {ssr:true})` -> `renderToSVGString()`), then
 * embedded as a data-URL `<img role="img" aria-label="...">` — the same
 * accessible-figure contract the fixture PNG path uses.
 *
 * No DOM, no new deps: `transform` and the option/data builders are imported
 * from the existing src modules (unchanged); only the chart geometry is
 * re-expressed here.
 */
import * as echarts from 'echarts'
import { transform } from '../../src/utils/Transform'
import type { IHydrographDatasource, IHydrographOptions } from '../../src/interfaces/st2'
import { buildFieldSheetHydrographOptions } from '../../src/pages/ocotillo/thing/hydrographDatasource'
import type { IPdfOptions } from '../../src/interfaces'
import { PDF_DEFAULT_VALUES } from '../../src/config'

/** Export box = the PDF card's aspect (555x228 pt, s.hydImage) at 2 px/pt —
 *  same constants as HydrographPngExporter.tsx / PRINT.scale in Hydrograph.tsx. */
export const HYDROGRAPH_EXPORT_WIDTH = 1110
export const HYDROGRAPH_EXPORT_HEIGHT = 456

/** Mockup tokens (field-notes-mockup.html `.hyd`), in canvas px at 2 px/pt. */
const PRINT = {
  ink: '#0f172a', // --fn-ink: axis titles
  accent: '#0f5786', // --fn-accent: line + hollow markers
  muted: '#64748b', // --fn-muted: tick labels
  divider: '#e2e8f0', // gridlines
  paper: '#ffffff',
  plotFill: '#fbfcfd', // mockup `.hyd` plot rect
  scale: 2, // export box 1110x456 px for the 555x228 pt card (pass 8)
} as const

/** Field-sheet chart options: the one builder the react-pdf path uses. */
export const fieldSheetOptions = (): IHydrographOptions =>
  buildFieldSheetHydrographOptions(
    PDF_DEFAULT_VALUES as IPdfOptions & Partial<IHydrographOptions>
  )

/** Port of Hydrograph.tsx `chartData` (dataset/series shaping, transform). */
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

/**
 * Port of Hydrograph.tsx's `printMode` chartOption branch: whole-calendar-year
 * axis (Jan 1 of the first data year -> Jan 1 of `frameEndYear`, leaving one
 * whole empty year band at the graph end for the fresh reading), year labels
 * on a category band per year through `frameEndYear - 1`, y bounds rounded to 0.5
 * steps with a half-step margin, inverted, mockup print tokens.
 */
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
  const frameEndYear = Math.max(lastYear + 2, resolvedVisitYear + 1)
  const xMin = new Date(firstYear, 0, 1).getTime()
  // Whole calendar-year bands: Jan 1 firstYear -> Jan 1 frameEndYear, so the
  // final band is empty for the hydrographer's fresh reading.
  const xMax = new Date(frameEndYear, 0, 1).getTime()
  // Half a unit of margin beyond the rounded bounds: 37.6…39.71 prints
  // 37.0…40.5 in 0.5 steps, which is what the mockup's tick column shows.
  const step = 0.5
  const yMin = Math.floor(Math.min(...values) / step) * step - step
  const yMax = Math.ceil(Math.max(...values) / step) * step + step

  return {
    animation: false,
    backgroundColor: PRINT.paper,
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
    // Mockup `.hyd`: the plot is a bordered #fbfcfd card, so the frame comes
    // from the grid and the axes drop their own lines.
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
    // Pass 8: the y title moves out of the rotated left margin and sits above
    // the plot, left edge on the grid, so the tick column is bare.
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
        splitNumber: frameEndYear - firstYear,
        minInterval: 365 * 24 * 60 * 60 * 1000,
        // Year labels come from the category axis below, which centres each
        // one in its band (mockup `.hyd` x ticks sit mid-year, not on Jan 1).
        axisLabel: { show: false },
        splitLine: {
          show: true,
          lineStyle: { color: PRINT.divider, width: 0.5 * k },
        },
      },
      // Label-only twin: same grid, one category per year, boundaryGap so each
      // year sits in the middle of its band.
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
      min: yMin,
      max: yMax,
      interval: step,
      scale: false,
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

/** Headless ECharts SVG SSR render (no DOM; echarts >= 5.3 `ssr:true`). */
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

/**
 * The sheet's hydrograph as a data URL (or null when there is no series):
 * same options and visit-year semantics as `useHydrographPdf().build()` — the
 * react-pdf path defaults visitYear to the current year.
 */
export const fieldSheetHydrographDataUrl = (
  datasource: IHydrographDatasource[],
  visitYear?: number
): string | null => {
  const options = fieldSheetOptions()
  const resolved =
    visitYear && Number.isFinite(visitYear) ? visitYear : new Date().getFullYear()
  const option = buildPrintChartOption(datasource, options, resolved)
  if (!option) return null // no-data branch: page 2 leaves the chart empty
  const svg = renderHydrographSvg(option)
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`
}
