import type { PdfFontMetricFace } from '../../fontMetrics.generated'

export const FIT_FLOOR = 0.25

export interface ResolvedTypography {
  fontFamily: string
  fontWeight: number
  fontSize: number
  lineHeight: number
  letterSpacing: number
  textTransform?: string
}

export interface FitEnvelope {
  width: number
  height: number
  lines?: number
}

export interface FitRequest extends FitEnvelope {
  text: string
  fontFamily?: string
  fontWeight?: number | string
  fontSize: number
  lineHeight?: number
  letterSpacing?: number
  textTransform?: string
}

export interface FitRun {
  text: string
  fontFamily?: string
  fontWeight?: number | string
  fontSize: number
  letterSpacing?: number
  textTransform?: string
}

export interface FitLineItem {
  runs: FitRun[]
  gap?: number
}

export interface FitLine {
  items: FitLineItem[]
  gap: number
  lineHeight?: number
}

interface RuntimeFace {
  family: string
  weight: number
  unitsPerEm: number
  defaultWidth: number
  ascii: number[]
  glyphs: Map<number, number>
  pairs: Map<number, { advance: number; glyphs: number }>
}

const faces = new Map<string, RuntimeFace>()
const families = new Map<string, RuntimeFace[]>()
let metricsReady = false

const normalizeWeight = (weight: number | string | undefined): number => {
  if (weight === 'bold') return 700
  if (weight === 'normal' || weight === undefined) return 400
  const parsed = typeof weight === 'number' ? weight : Number(weight)
  return Number.isFinite(parsed) ? parsed : 400
}

export function setPdfFontMetrics(entries: PdfFontMetricFace[]): void {
  faces.clear()
  families.clear()
  for (const entry of entries) {
    const glyphs = new Map<number, number>()
    for (let index = 0; index + 1 < entry.glyphs.length; index += 2) {
      glyphs.set(entry.glyphs[index], entry.glyphs[index + 1])
    }
    const pairs = new Map<number, { advance: number; glyphs: number }>()
    if (entry.pairs) {
      const binary = globalThis.atob(entry.pairs)
      const bytes = new Uint8Array(binary.length)
      for (let index = 0; index < binary.length; index++) {
        bytes[index] = binary.charCodeAt(index)
      }
      const view = new DataView(bytes.buffer)
      for (let offset = 0; offset + 8 <= bytes.length; offset += 8) {
        const left = view.getInt16(offset, true)
        const right = view.getInt16(offset + 2, true)
        const advance = view.getInt16(offset + 4, true)
        const glyphDelta = view.getInt16(offset + 6, true)
        pairs.set(left * 65536 + right, { advance, glyphs: glyphDelta })
      }
    }
    const runtime: RuntimeFace = {
      family: entry.family,
      weight: entry.weight,
      unitsPerEm: entry.unitsPerEm,
      defaultWidth: entry.defaultWidth,
      ascii: entry.ascii,
      glyphs,
      pairs,
    }
    faces.set(`${entry.family}|${entry.weight}`, runtime)
    const list = families.get(entry.family) ?? []
    list.push(runtime)
    families.set(entry.family, list)
  }
  metricsReady = true
}

const getFace = (family: string, weight: number | string | undefined): RuntimeFace => {
  if (!metricsReady) {
    throw new Error(
      'PDF font metrics are not loaded; await loadPdfFonts() before rendering Field Compilation Notes.',
    )
  }
  const normalized = normalizeWeight(weight)
  const exact = faces.get(`${family}|${normalized}`)
  if (exact) return exact
  const list = families.get(family)
  if (list && list.length > 0) {
    return [...list].sort(
      (left, right) => Math.abs(left.weight - normalized) - Math.abs(right.weight - normalized),
    )[0]
  }
  throw new Error(`No PDF font metrics registered for ${family} at weight ${normalized}.`)
}

const flattenStyle = (style: unknown): Record<string, unknown> => {
  const flat: Record<string, unknown> = {}
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item)
    } else if (value && typeof value === 'object') {
      Object.assign(flat, value)
    }
  }
  visit(style)
  return flat
}

export function resolveTypography(style: unknown): ResolvedTypography {
  const flat = flattenStyle(style)
  const fontSize = typeof flat.fontSize === 'number' ? flat.fontSize : 8.5
  const lineHeight = typeof flat.lineHeight === 'number' ? flat.lineHeight : 1.25
  const letterSpacing = typeof flat.letterSpacing === 'number' ? flat.letterSpacing : 0
  const fontFamily = typeof flat.fontFamily === 'string' ? flat.fontFamily : 'Public Sans'
  const fontWeight = normalizeWeight(
    typeof flat.fontWeight === 'number' || typeof flat.fontWeight === 'string'
      ? flat.fontWeight
      : undefined,
  )
  const textTransform =
    typeof flat.textTransform === 'string' ? flat.textTransform : undefined
  return { fontFamily, fontWeight, fontSize, lineHeight, letterSpacing, textTransform }
}

const applyTransform = (text: string, transform?: string): string => {
  switch (transform?.toLowerCase()) {
    case 'uppercase':
      return text.toUpperCase()
    case 'lowercase':
      return text.toLowerCase()
    case 'capitalize':
      return text.replace(/\b\p{L}/gu, (letter) => letter.toUpperCase())
    default:
      return text
  }
}

interface MeasureStyle {
  fontFamily?: string
  fontWeight?: number | string
  fontSize: number
  letterSpacing?: number
  textTransform?: string
}

const measureTransformed = (text: string, style: MeasureStyle): number => {
  const face = getFace(style.fontFamily ?? 'Public Sans', style.fontWeight)
  const transformed = applyTransform(text, style.textTransform)
  const characters = Array.from(transformed)
  let units = 0
  let glyphCount = 0
  for (let index = 0; index < characters.length; index++) {
    const codepoint = characters[index].codePointAt(0) ?? 0
    if (codepoint >= 32 && codepoint <= 126) {
      units += face.ascii[codepoint - 32] ?? face.defaultWidth
    } else {
      units += face.glyphs.get(codepoint) ?? face.defaultWidth
    }
    glyphCount += 1
    if (index + 1 < characters.length) {
      const next = characters[index + 1].codePointAt(0) ?? 0
      if (codepoint <= 0xffff && next <= 0xffff) {
        const pair = face.pairs.get(codepoint * 65536 + next)
        if (pair) {
          units += pair.advance
          glyphCount += pair.glyphs
        }
      }
    }
  }
  return (
    (units * style.fontSize) / face.unitsPerEm +
    (style.letterSpacing ?? 0) * Math.max(0, glyphCount)
  )
}

export function measureTextWidth(text: string, style: MeasureStyle): number {
  return measureTransformed(text, style)
}

export function measureStyledText(text: string, style: unknown): number {
  const typography = resolveTypography(style)
  return measureTransformed(text, typography)
}

export interface WrappedLine {
  text: string
  width: number
}

export function wrapLines(text: string, request: FitRequest, fontSize: number): WrappedLine[] {
  const typography = resolveTypography(request)
  const measure: MeasureStyle = {
    fontFamily: typography.fontFamily,
    fontWeight: typography.fontWeight,
    fontSize,
    letterSpacing: typography.letterSpacing,
    textTransform: typography.textTransform,
  }
  const transformed = applyTransform(text, typography.textTransform)
  const lines: WrappedLine[] = []
  for (const paragraph of transformed.split('\n')) {
    if (paragraph.length === 0) {
      lines.push({ text: '', width: 0 })
      continue
    }
    const tokens = paragraph.match(/\S+|\s+/g) ?? []
    let lineText = ''
    let lineWidth = 0
    let hasContent = false
    let pendingSpace = ''
    let pendingSpaceWidth = 0
    for (const token of tokens) {
      const tokenWidth = measureTransformed(token, measure)
      if (/^\s+$/.test(token)) {
        pendingSpace += token
        pendingSpaceWidth += tokenWidth
        continue
      }
      if (!hasContent) {
        lineText = token
        lineWidth = tokenWidth
        hasContent = true
        pendingSpace = ''
        pendingSpaceWidth = 0
        continue
      }
      const candidate = lineWidth + pendingSpaceWidth + tokenWidth
      if (candidate <= request.width + 1e-6) {
        lineText += pendingSpace + token
        lineWidth = candidate
      } else {
        lines.push({ text: lineText, width: lineWidth })
        lineText = token
        lineWidth = tokenWidth
      }
      pendingSpace = ''
      pendingSpaceWidth = 0
    }
    if (hasContent) {
      lines.push({ text: lineText, width: lineWidth })
    } else if (paragraph.length > 0) {
      lines.push({ text: '', width: 0 })
    }
  }
  return lines
}

const assertEnvelope = (width: number, height: number, lines: number | undefined, caller: string): void => {
  if (!Number.isFinite(width) || width <= 0) {
    throw new Error(`${caller}: fit envelope width must be a positive finite number, got ${width}.`)
  }
  if (!Number.isFinite(height) || height <= 0) {
    throw new Error(`${caller}: fit envelope height must be a positive finite number, got ${height}.`)
  }
  if (lines !== undefined && (!Number.isFinite(lines) || lines <= 0)) {
    throw new Error(`${caller}: fit envelope line count must be positive, got ${lines}.`)
  }
}

const fitsText = (text: string, request: FitRequest, size: number): boolean => {
  const typography = resolveTypography(request)
  const wrapped = wrapLines(text, request, size)
  if (request.lines !== undefined && wrapped.length > request.lines) return false
  if (wrapped.some((line) => line.width > request.width + 1e-6)) return false
  const height = wrapped.length * size * typography.lineHeight
  return height <= request.height + 1e-6
}

const describeFailure = (request: FitRequest, nominalLines: WrappedLine[]): string => {
  const longest = nominalLines.reduce((max, line) => Math.max(max, line.width), 0)
  return [
    `fitFontSize: text does not fit envelope even at floor ${FIT_FLOOR}pt`,
    `(width=${request.width}pt, height=${request.height}pt, lines=${request.lines ?? 'unbounded'})`,
    `font=${request.fontFamily ?? 'Public Sans'}:${normalizeWeight(request.fontWeight)}`,
    `nominalLines=${nominalLines.length}, nominalLongest=${longest.toFixed(2)}pt,`,
    `text=${JSON.stringify(request.text.slice(0, 80))}`,
  ].join(' ')
}

export function fitFontSize(request: FitRequest): number {
  assertEnvelope(request.width, request.height, request.lines, 'fitFontSize')
  const nominal = request.fontSize
  if (fitsText(request.text, request, nominal)) return nominal
  const nominalLines = wrapLines(request.text, request, nominal)
  if (nominal <= FIT_FLOOR || !fitsText(request.text, request, FIT_FLOOR)) {
    throw new Error(describeFailure(request, nominalLines))
  }
  let low = FIT_FLOOR
  let high = nominal
  for (let iteration = 0; iteration < 28; iteration++) {
    const mid = (low + high) / 2
    if (fitsText(request.text, request, mid)) low = mid
    else high = mid
  }
  let result = Math.max(FIT_FLOOR, Math.floor(low * 100) / 100)
  if (!fitsText(request.text, request, result)) {
    result = Math.max(FIT_FLOOR, Math.floor((result - 0.01) * 100) / 100)
  }
  if (!fitsText(request.text, request, result)) {
    throw new Error(describeFailure(request, nominalLines))
  }
  return result < nominal ? result : nominal
}

export const fontSizeAtScale = (base: number, scale: number): number => {
  if (scale >= 1) return base
  return Math.max(FIT_FLOOR, Math.floor(base * scale * 100 + 1e-9) / 100)
}

const measureLineAtScale = (line: FitLine, scale: number): { width: number; maxFont: number } => {
  let width = 0
  let maxFont = 0
  for (let index = 0; index < line.items.length; index++) {
    const item = line.items[index]
    if (index > 0) width += line.gap
    for (let runIndex = 0; runIndex < item.runs.length; runIndex++) {
      const run = item.runs[runIndex]
      if (runIndex > 0) width += item.gap ?? 0
      const size = run.fontSize * scale
      width += measureTransformed(run.text, {
        fontFamily: run.fontFamily,
        fontWeight: run.fontWeight,
        fontSize: size,
        letterSpacing: run.letterSpacing,
        textTransform: run.textTransform,
      })
      maxFont = Math.max(maxFont, size)
    }
  }
  return { width, maxFont }
}

export interface FitLinesRequest {
  lines: FitLine[]
  width: number
  height: number
  lineGap?: number
}

export function fitUniformScale(request: FitLinesRequest): number {
  assertEnvelope(request.width, request.height, undefined, 'fitUniformScale')
  const lineGap = request.lineGap ?? 0
  const minBase = Math.min(
    ...request.lines.flatMap((line) => line.items.flatMap((item) => item.runs.map((run) => run.fontSize))),
  )
  if (!Number.isFinite(minBase) || minBase <= 0) {
    if (request.lines.every((line) => line.items.length === 0)) return 1
    throw new Error('fitUniformScale: every run needs a positive base fontSize.')
  }
  const minScale = Math.max(FIT_FLOOR / minBase, 0.0001)
  const fits = (scale: number): boolean => {
    let height = 0
    for (let index = 0; index < request.lines.length; index++) {
      const line = request.lines[index]
      if (line.items.length === 0) continue
      height += (index > 0 ? lineGap : 0) + (measureLineAtScale(line, scale).maxFont ?? 0) * (line.lineHeight ?? 1.25)
    }
    if (height > request.height + 1e-6) return false
    return request.lines.every(
      (line) => line.items.length === 0 || measureLineAtScale(line, scale).width <= request.width + 1e-6,
    )
  }
  if (fits(1)) return 1
  if (!fits(minScale)) {
    const widths = request.lines.map((line) => measureLineAtScale(line, minScale).width.toFixed(2))
    throw new Error(
      `fitUniformScale: content does not fit envelope even at font floor ${FIT_FLOOR}pt ` +
        `(width=${request.width}pt, height=${request.height}pt, lineWidthsAtFloor=[${widths.join(', ')}]).`,
    )
  }
  let low = minScale
  let high = 1
  for (let iteration = 0; iteration < 28; iteration++) {
    const mid = (low + high) / 2
    if (fits(mid)) low = mid
    else high = mid
  }
  return Math.max(minScale, Math.floor(low * 10000) / 10000)
}
