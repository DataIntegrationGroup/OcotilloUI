import {
  Component,
  createElement,
  ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import { HydrographPngExporter } from '@/components/HydrographPngExporter'
import { PDF_DEFAULT_VALUES } from '@/config'
import type { IPdfOptions } from '@/interfaces'
import type {
  IHydrographDatasource,
  IHydrographOptions,
} from '@/interfaces/st2'
import { buildFieldSheetHydrographOptions } from '@/pages/ocotillo/thing/hydrographDatasource'

export type HydrographPdfResult =
  | { ok: true; dataUrl: string }
  | {
      ok: false
      error:
        | 'no-data'
        | 'timeout'
        | 'render-failed'
        | 'superseded'
        | 'unmounted'
      message?: string
    }

export const HYDROGRAPH_PDF_TIMEOUT_MS = 8000

export const FIELD_SHEET_HYDROGRAPH_OPTIONS: IHydrographOptions =
  buildFieldSheetHydrographOptions(
    PDF_DEFAULT_VALUES as IPdfOptions & Partial<IHydrographOptions>
  )

export const hydrographImageOf = (
  result: HydrographPdfResult | null | undefined
) => (result?.ok ? result.dataUrl : null)

class HydrographErrorBoundary extends Component<
  { onError: (message: string) => void; children?: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    this.props.onError(error instanceof Error ? error.message : String(error))
  }
  render() {
    return this.state.failed ? null : (this.props.children ?? null)
  }
}

type Job = {
  key: number
  series: IHydrographDatasource[]
  visitYear: number
  settle: (result: HydrographPdfResult) => void
}

export const useHydrographPdf = () => {
  const [job, setJob] = useState<Job | null>(null)
  const current = useRef<Job | null>(null)

  useEffect(
    () => () => {
      current.current?.settle({ ok: false, error: 'unmounted' })
    },
    []
  )

  const build = useCallback(
    (
      series: IHydrographDatasource[],
      visitYear: number = new Date().getFullYear()
    ): Promise<HydrographPdfResult> => {
      current.current?.settle({ ok: false, error: 'superseded' })
      if (!series.length || !series.some((s) => s.data?.length)) {
        return Promise.resolve({ ok: false, error: 'no-data' })
      }
      return new Promise<HydrographPdfResult>((resolve) => {
        let timer: ReturnType<typeof setTimeout> | undefined
        const next: Job = {
          key: Date.now() + Math.random(),
          series,
          visitYear,
          settle: (result) => {
            if (current.current !== next) return
            current.current = null
            if (timer) clearTimeout(timer)
            setJob((active) => (active === next ? null : active))
            resolve(result)
          },
        }
        timer = setTimeout(
          () => next.settle({ ok: false, error: 'timeout' }),
          HYDROGRAPH_PDF_TIMEOUT_MS
        )
        current.current = next
        setJob(next)
      })
    },
    []
  )

  const element = job
    ? createElement(
        HydrographErrorBoundary,
        {
          key: job.key,
          onError: (message: string) =>
            job.settle({ ok: false, error: 'render-failed', message }),
        },
        createElement(HydrographPngExporter, {
          datasource: job.series,
          options: FIELD_SHEET_HYDROGRAPH_OPTIONS,
          visitYear: job.visitYear,
          printMode: true,
          refreshKey: job.key,
          onPngReady: (dataUrl: string) => job.settle({ ok: true, dataUrl }),
          onError: (message: string) =>
            job.settle({ ok: false, error: 'render-failed', message }),
        })
      )
    : null

  return { build, element }
}
