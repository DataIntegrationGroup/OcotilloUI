import type { RenderHtmlOptions } from '@formepdf/html'
import {
  OUTFIT_400,
  OUTFIT_400_FACE,
  OUTFIT_700,
  OUTFIT_700_FACE,
  PUBLIC_SANS_400,
  PUBLIC_SANS_400_FACE,
  PUBLIC_SANS_700,
  PUBLIC_SANS_700_FACE,
} from './fonts.generated'

export type FormeRenderOptions = Pick<RenderHtmlOptions, 'css' | 'auditContent'>

type FormeModule = typeof import('@formepdf/html/browser')

let formeModule: Promise<FormeModule> | null = null

const loadFormeModule = (): Promise<FormeModule> => {
  if (!formeModule) {
    formeModule = import('@formepdf/html/browser').catch((error) => {
      formeModule = null
      throw error
    })
  }
  return formeModule
}

type PtSides = { top: number; right: number; bottom: number; left: number }
type Rgb = { r: number; g: number; b: number; a?: number }

type FormeLayoutStyle = {
  padding?: PtSides
  margin?: PtSides
  borderWidth?: PtSides
  borderColor?: Record<string, Rgb | undefined>
  backgroundColor?: Rgb
  width?: unknown
  height?: unknown
}

type FormeLayoutNode = {
  nodeType?: string
  x?: number
  y?: number
  width?: number
  height?: number
  style?: FormeLayoutStyle
  children?: FormeLayoutNode[]
}

type FormeSheetFillTarget = {
  nmTop: number
  bandHeight: number
  nmboxNaturalHeight: number
  gnFieldNaturalHeight: number
  rowsExtentBelowContentTop: number
  contentPaddingTop: number
  contentPaddingBottom: number
  contentBorderBottom: number
}

const SHEET_PAGE_WIDTH_PT = 612
const SHEET_PAGE_HEIGHT_PT = 792
const SHEET_PAGE_MARGIN_PT = 28
const SHEET_CONTENT_BOTTOM_PT = SHEET_PAGE_HEIGHT_PT - SHEET_PAGE_MARGIN_PT
const NM_BRAND_RGB: Rgb = { r: 20 / 255, g: 61 / 255, b: 91 / 255 }

const sameRgb = (a: Rgb | undefined, b: Rgb): boolean =>
  Boolean(a) &&
  Math.abs(a!.r - b.r) < 0.005 &&
  Math.abs(a!.g - b.g) < 0.005 &&
  Math.abs(a!.b - b.b) < 0.005

const walkLayout = (node: FormeLayoutNode, visit: (n: FormeLayoutNode) => void): void => {
  visit(node)
  for (const child of node.children ?? []) walkLayout(child, visit)
}

const collectSheetFillTargets = (pages: unknown[]): FormeSheetFillTarget[] => {
  const targets: FormeSheetFillTarget[] = []
  const seen = new Set<FormeLayoutNode>()
  for (const page of pages as Array<{ elements?: FormeLayoutNode[] }>) {
    for (const element of page.elements ?? []) {
      walkLayout(element, (node) => {
        if (seen.has(node)) return
        const style = node.style
        if (
          !style ||
          Math.abs((node.width ?? 0) - SHEET_PAGE_WIDTH_PT) > 0.5 ||
          Math.abs((node.height ?? 0) - SHEET_PAGE_HEIGHT_PT) > 0.5 ||
          style.padding?.bottom !== SHEET_PAGE_MARGIN_PT
        )
          return
        const children = node.children ?? []
        const nm = children[children.length - 1]
        if (!nm || nm.children?.length !== 2) return
        const [band, nmbox] = nm.children
        if (!sameRgb(band.style?.backgroundColor, NM_BRAND_RGB)) return
        if (nmbox.style?.borderWidth?.bottom !== 1) return
        if (!sameRgb(nmbox.style?.borderColor?.bottom, NM_BRAND_RGB)) return
        seen.add(node)
        const rows = (nmbox.children ?? []).slice(0, -1)
        const lastRow = rows[rows.length - 1]
        const gnField = (nmbox.children ?? [])[rows.length]
        if (!lastRow || !gnField) return
        const contentTop = (nmbox.y ?? 0) + (nmbox.style?.padding?.top ?? 0)
        targets.push({
          nmTop: nm.y ?? 0,
          bandHeight: band.height ?? 0,
          nmboxNaturalHeight: nmbox.height ?? 0,
          gnFieldNaturalHeight: gnField.height ?? 0,
          rowsExtentBelowContentTop:
            (lastRow.y ?? 0) + (lastRow.height ?? 0) + (lastRow.style?.margin?.bottom ?? 0) - contentTop,
          contentPaddingTop: nmbox.style?.padding?.top ?? 0,
          contentPaddingBottom: nmbox.style?.padding?.bottom ?? 0,
          contentBorderBottom: nmbox.style?.borderWidth?.bottom ?? 0,
        })
      })
    }
  }
  return targets
}

const ptValue = (value: number): string => `${Number(value.toFixed(3))}pt`

const injectSheetFillHeights = (html: string, targets: FormeSheetFillTarget[]): string => {
  let out = html
  const replaceFirst = (marker: string, style: string): void => {
    const index = out.indexOf(marker)
    if (index < 0) throw new Error(`renderHtmlToPdf: sheet fill marker missing: ${marker}`)
    out = `${out.slice(0, index)}${marker.replace('>', ` style="${style}">`)}${out.slice(index + marker.length)}`
  }
  for (const target of targets) {
    const nmHeight = Math.max(target.bandHeight + target.nmboxNaturalHeight, SHEET_CONTENT_BOTTOM_PT - target.nmTop)
    const nmboxHeight = Math.max(target.nmboxNaturalHeight, nmHeight - target.bandHeight)
    const gnFieldHeight = Math.max(
      target.gnFieldNaturalHeight,
      nmboxHeight -
        target.contentBorderBottom -
        target.contentPaddingTop -
        target.contentPaddingBottom -
        target.rowsExtentBelowContentTop
    )
    replaceFirst('<div class="nm">', `height:${ptValue(nmHeight)}`)
    replaceFirst('<div class="nmbox">', `height:${ptValue(nmboxHeight)};box-sizing:border-box`)
    replaceFirst('<div class="gnField">', `height:${ptValue(gnFieldHeight)}`)
  }
  return out
}

export const renderHtmlToPdf = async (
  html: string,
  options: FormeRenderOptions & { lang?: string } = {}
): Promise<{ pdf: Uint8Array; warnings: string[] }> => {
  const forme = await loadFormeModule()
  const fonts = [
    { ...OUTFIT_400_FACE, data: OUTFIT_400 },
    { ...OUTFIT_700_FACE, data: OUTFIT_700 },
    { ...PUBLIC_SANS_400_FACE, data: PUBLIC_SANS_400 },
    { ...PUBLIC_SANS_700_FACE, data: PUBLIC_SANS_700 },
  ]
  const renderOptions: RenderHtmlOptions = {
    pdfUa: true,
    lang: options.lang ?? 'en-US',
    css: options.css,
    auditContent: options.auditContent,
    fonts,
  }
  let effectiveHtml = html
  if (html.includes('class="nm"')) {
    const probe = forme.renderHtmlWithLayout(effectiveHtml, renderOptions)
    effectiveHtml = injectSheetFillHeights(html, collectSheetFillTargets(probe.layout.pages ?? []))
  }
  const result = forme.renderHtml(effectiveHtml, renderOptions)
  return { pdf: result.pdf, warnings: result.warnings }
}

export const pdfBytesToBlob = (pdf: Uint8Array): Blob =>
  new Blob([pdf.slice().buffer as ArrayBuffer], { type: 'application/pdf' })

export const downloadPdfBytes = (pdf: Uint8Array, filename: string): string => {
  const name = filename.endsWith('.pdf') ? filename : `${filename}.pdf`
  const url = URL.createObjectURL(pdfBytesToBlob(pdf))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  URL.revokeObjectURL(url)
  return name
}
