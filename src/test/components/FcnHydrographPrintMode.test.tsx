// @vitest-environment jsdom
/**
 * Print-mode chart export for BDMS-1635 J2: fixed 555x228 pt export box,
 * visit-year framing, onPngReady/onError settlement, and the untouched
 * interactive path when printMode is off. ECharts is mocked (no real canvas);
 * everything else runs the real Hydrograph / HydrographPngExporter code.
 */
import { act, render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  HYDROGRAPH_EXPORT_HEIGHT,
  HYDROGRAPH_EXPORT_WIDTH,
  HydrographPngExporter,
} from '@/components/HydrographPngExporter'
import { Hydrograph } from '@/components/Hydrographs/Hydrograph'
import {
  FIELD_SHEET_HYDROGRAPH_OPTIONS,
  HYDROGRAPH_PDF_TIMEOUT_MS,
  hydrographImageOf,
  useHydrographPdf,
} from '@/components/pdf/fieldCompilation/hydrographPdf'
import type {
  IHydrographDatasource,
  IHydrographOptions,
} from '@/interfaces/st2'

/** jsdom rAF fallback so the exporter's next-frame export is deterministic. */
if (typeof globalThis.requestAnimationFrame !== 'function') {
  globalThis.requestAnimationFrame = ((cb: (t: number) => void) =>
    setTimeout(
      () => cb(Date.now()),
      0
    )) as unknown as typeof requestAnimationFrame
  globalThis.cancelAnimationFrame = ((id: number) =>
    clearTimeout(id)) as unknown as typeof cancelAnimationFrame
}

const h = vi.hoisted(() => ({
  dataUrl: 'data:image/png;base64,TESTPNG' as string,
  lastOption: null as any,
  skipChartReady: false,
}))

vi.mock('echarts-for-react', async () => {
  const React = await import('react')
  const makeInstance = () => ({
    handlers: [] as Array<[string, () => void]>,
    on(event: string, handler: () => void) {
      this.handlers.push([event, handler])
    },
    getDataURL: () => h.dataUrl,
  })
  return {
    default: React.forwardRef((props: any, ref: any) => {
      const instRef = React.useRef<ReturnType<typeof makeInstance> | null>(null)
      if (!instRef.current) instRef.current = makeInstance()
      h.lastOption = props.option
      React.useImperativeHandle(ref, () => ({
        getEchartsInstance: () => instRef.current,
      }))
      React.useEffect(() => {
        if (!h.skipChartReady) props.onChartReady?.(instRef.current)
      }, [])
      return null
    }),
  }
})

const datasource: IHydrographDatasource[] = [
  {
    id: 1,
    name: 'WL-0217',
    style: 'scatter',
    data: [
      { phenomenonTime: new Date('2024-06-03T14:15:00Z'), result: 41.75 },
      { phenomenonTime: new Date('2026-02-11T10:00:00Z'), result: 38.9 },
    ],
  },
]

const printOptions: IHydrographOptions = { invertYAxis: true }

beforeEach(() => {
  h.dataUrl = 'data:image/png;base64,TESTPNG'
  h.lastOption = null
  h.skipChartReady = false
})

describe('fixed export dimensions', () => {
  it('exports the 555x228 pt card at 2 px/pt', () => {
    expect(HYDROGRAPH_EXPORT_WIDTH).toBe(555 * 2)
    expect(HYDROGRAPH_EXPORT_HEIGHT).toBe(228 * 2)
  })
})

describe('HydrographPngExporter (print mode)', () => {
  it('exports on chart ready via the next animation frame and settles once', async () => {
    const onPngReady = vi.fn()
    const onError = vi.fn()
    render(
      <HydrographPngExporter
        datasource={datasource}
        options={printOptions}
        printMode
        refreshKey={7}
        visitYear={2026}
        onPngReady={onPngReady}
        onError={onError}
      />
    )

    await waitFor(() => expect(onPngReady).toHaveBeenCalledTimes(1))
    expect(onPngReady).toHaveBeenCalledWith('data:image/png;base64,TESTPNG')
    expect(onError).not.toHaveBeenCalled()

    // The print option actually reached the chart: bordered grid card, no
    // dataZoom slider, dual year axis, 0.5-step y ticks, mockup title graphic.
    const option = h.lastOption
    expect(option.animation).toBe(false)
    expect(option.backgroundColor).toBe('#ffffff')
    expect(option.dataZoom).toEqual([])
    expect(option.grid).toMatchObject({
      show: true,
      backgroundColor: '#fbfcfd',
    })
    expect(Array.isArray(option.xAxis)).toBe(true)
    expect(option.xAxis).toHaveLength(2)
    expect(option.xAxis[1]).toMatchObject({ type: 'category', name: 'Year' })
    expect(option.yAxis.interval).toBe(0.5)
    expect(option.graphic[0].style.text).toContain(
      'Depth to water below ground surface (ft)'
    )
  })

  it('fires onError when the painted chart yields no image', async () => {
    h.dataUrl = ''
    const onPngReady = vi.fn()
    const onError = vi.fn()
    render(
      <HydrographPngExporter
        datasource={datasource}
        options={printOptions}
        printMode
        refreshKey={1}
        visitYear={2026}
        onPngReady={onPngReady}
        onError={onError}
      />
    )
    await waitFor(() =>
      expect(onError).toHaveBeenCalledWith(
        'chart painted but produced no image'
      )
    )
    expect(onPngReady).not.toHaveBeenCalled()
  })

  it('survives export-dependency changes (options/visitYear/refreshKey) without re-exporting', async () => {
    const onPngReady = vi.fn()
    const view = render(
      <HydrographPngExporter
        datasource={datasource}
        options={printOptions}
        printMode
        refreshKey={1}
        visitYear={2026}
        onPngReady={onPngReady}
      />
    )
    await waitFor(() => expect(onPngReady).toHaveBeenCalledTimes(1))
    view.rerender(
      <HydrographPngExporter
        datasource={datasource}
        options={{ ...printOptions, useCompact: true }}
        printMode
        refreshKey={2}
        visitYear={2027}
        onPngReady={onPngReady}
      />
    )
    // First export already won; the remounted chart must not export again.
    expect(onPngReady).toHaveBeenCalledTimes(1)
  })

  it('aligns the print chart to the mockup calendar-year grid', async () => {
    const onPngReady = vi.fn()
    render(
      <HydrographPngExporter
        datasource={datasource}
        options={printOptions}
        printMode
        refreshKey={1}
        visitYear={2026}
        onPngReady={onPngReady}
      />
    )
    await waitFor(() => expect(onPngReady).toHaveBeenCalledTimes(1))
    expect(h.lastOption.grid).toMatchObject({
      left: 92,
      right: 32,
      top: 56,
      bottom: 68,
    })
    expect(h.lastOption.graphic[0].top).toBe(6)
    expect(h.lastOption.xAxis[0].min).toBe(new Date(2024, 0, 1).getTime())
    expect(h.lastOption.xAxis[0].max).toBe(new Date(2028, 0, 1).getTime())
    expect(h.lastOption.xAxis[1].data).toEqual(['2024', '2025', '2026', '2027'])
  })
})

describe('HydrographPngExporter (interactive legacy mode)', () => {
  it('re-exports when refreshKey or options change', async () => {
    const onPngReady = vi.fn()
    const view = render(
      <HydrographPngExporter
        datasource={datasource}
        refreshKey={1}
        onPngReady={onPngReady}
      />
    )
    await waitFor(() => expect(onPngReady).toHaveBeenCalledTimes(1))
    view.rerender(
      <HydrographPngExporter
        datasource={datasource}
        refreshKey={2}
        onPngReady={onPngReady}
      />
    )
    await waitFor(() => expect(onPngReady).toHaveBeenCalledTimes(2))
  })
})

describe('Hydrograph interactive path (printMode off)', () => {
  it('keeps the legacy screen option: dataset series, zoom sliders, y title', async () => {
    render(<Hydrograph datasource={datasource} options={undefined} />)
    await waitFor(() => expect(h.lastOption).toBeTruthy())
    const option = h.lastOption
    expect(option.grid).toBeUndefined()
    expect(Array.isArray(option.dataZoom)).toBe(true)
    expect(option.dataZoom).toHaveLength(2)
    expect(option.yAxis.name).toBe('Depth To Water Below Ground Surface (ft)')
    expect(option.series[0]).toMatchObject({
      type: 'scatter',
      symbol: 'circle',
    })
    expect(option.dataset).toHaveLength(1)
  })
})

/** Renders the hook's `element`, exactly as render-fcn.ts / page 2 would. */
const renderHookBoundary = () => {
  let build!: ReturnType<typeof useHydrographPdf>['build']
  function Harness() {
    const hook = useHydrographPdf()
    build = hook.build
    return <>{hook.element}</>
  }
  render(<Harness />)
  return { getBuild: () => build }
}

describe('useHydrographPdf boundary hook', () => {
  it('exposes print options and timeout backstop constants', () => {
    expect(FIELD_SHEET_HYDROGRAPH_OPTIONS).toEqual({
      useNormalization: undefined,
      useElevation: undefined,
      useCompact: undefined,
      dataZoom: undefined,
      showToolbox: undefined,
      invertYAxis: undefined,
    })
    expect(HYDROGRAPH_PDF_TIMEOUT_MS).toBe(8000)
    expect(hydrographImageOf({ ok: true, dataUrl: 'data:x' })).toBe('data:x')
    expect(hydrographImageOf({ ok: false, error: 'no-data' })).toBeNull()
    expect(hydrographImageOf(null)).toBeNull()
  })

  it('resolves no-data without mounting a chart', async () => {
    const { getBuild } = renderHookBoundary()
    let pending!: Promise<any>
    act(() => {
      pending = getBuild()([], 2026)
    })
    await expect(pending).resolves.toEqual({ ok: false, error: 'no-data' })
    expect(h.lastOption).toBe(null)
  })

  it('mounts the exporter at the boundary and resolves a PNG data URL', async () => {
    const { getBuild } = renderHookBoundary()
    let pending!: Promise<any>
    act(() => {
      pending = getBuild()(datasource, 2026)
    })
    await expect(pending).resolves.toEqual({
      ok: true,
      dataUrl: 'data:image/png;base64,TESTPNG',
    })
    // The mount went through the print path with field-sheet options.
    await waitFor(() => expect(h.lastOption.grid).toBeTruthy())
  })

  it('settles render-failed when the chart produces no image', async () => {
    h.dataUrl = ''
    const { getBuild } = renderHookBoundary()
    let pending!: Promise<any>
    act(() => {
      pending = getBuild()(datasource, 2026)
    })
    await expect(pending).resolves.toEqual({
      ok: false,
      error: 'render-failed',
      message: 'chart painted but produced no image',
    })
  })

  it('settles timeout (backstop) when the chart never reports ready', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      h.skipChartReady = true
      const { getBuild } = renderHookBoundary()
      let pending!: Promise<any>
      act(() => {
        pending = getBuild()(datasource, 2026)
      })
      await act(async () => {
        await vi.advanceTimersByTimeAsync(HYDROGRAPH_PDF_TIMEOUT_MS)
      })
      await expect(pending).resolves.toEqual({ ok: false, error: 'timeout' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('settles unmounted when the hook unmounts with a job in flight', async () => {
    h.skipChartReady = true
    let build!: ReturnType<typeof useHydrographPdf>['build']
    function Harness() {
      const hook = useHydrographPdf()
      build = hook.build
      return <>{hook.element}</>
    }
    const { unmount } = render(<Harness />)
    let pending!: Promise<any>
    act(() => {
      pending = build(datasource, 2026)
    })
    unmount()
    await expect(pending).resolves.toEqual({ ok: false, error: 'unmounted' })
  })
})
