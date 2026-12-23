import { cloneElement, createElement, type ReactElement, type ReactNode } from 'react'
import {
  Circle,
  Ellipse,
  G,
  Path,
  Polygon,
  Polyline,
  Rect,
  Text,
} from '@react-pdf/renderer'

type Attrs = Record<string, string>

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
}

const decodeEntities = (value: string): string =>
  value
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) =>
      String.fromCharCode(parseInt(h, 16))
    )
    .replace(
      /&(amp|lt|gt|quot|apos);/g,
      (_, name: string) => NAMED_ENTITIES[name]
    )

const parseAttrs = (raw: string): Attrs => {
  const out: Attrs = {}
  const re = /([A-Za-z_:[\w.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
  let m: RegExpExecArray | null
  while ((m = re.exec(raw)) !== null) {
    out[m[1]] = decodeEntities(m[2] ?? m[3] ?? '')
  }
  return out
}

const PAINT_RENAME: Record<string, string> = {
  'fill-rule': 'fillRule',
  'fill-opacity': 'fillOpacity',
  'stroke-width': 'strokeWidth',
  'stroke-linecap': 'strokeLinecap',
  'stroke-linejoin': 'strokeLinejoin',
  'stroke-opacity': 'strokeOpacity',
}

const paintProps = (attrs: Attrs): Record<string, string> => {
  const out: Record<string, string> = {}
  for (const [name, value] of Object.entries(attrs)) {
    const key = PAINT_RENAME[name] ?? name
    if (
      [
        'fill',
        'fillOpacity',
        'stroke',
        'strokeWidth',
        'strokeLinecap',
        'strokeLinejoin',
        'strokeOpacity',
      ].includes(key) &&
      value !== '' &&
      value !== 'none'
    ) {
      out[key] = value
    }
  }
  return out
}

const num = (attrs: Attrs, name: string): number | undefined => {
  const v = attrs[name]
  if (v === undefined || v === '') return undefined
  const n = Number(v)
  return Number.isFinite(n) ? n : undefined
}

const styleProps = (attrs: Attrs): Record<string, unknown> => {
  const style = attrs.style
  if (!style) return {}
  const out: Record<string, unknown> = {}
  for (const decl of style.split(';')) {
    const idx = decl.indexOf(':')
    if (idx < 0) continue
    const k = decl.slice(0, idx).trim()
    const v = decl.slice(idx + 1).trim()
    if (k === 'font-size') out.fontSize = Number.parseFloat(v)
    else if (k === 'font-weight') out.fontWeight = Number.parseFloat(v)
    else if (k === 'fill') out.fill = v
  }
  return out
}

const SKIP_TAGS = new Set([
  'style',
  'defs',
  'clippath',
  'lineargradient',
  'radialgradient',
  'stop',
  'title',
  'desc',
])

type OpenTag = { tag: string; attrs: Attrs; text: string }

const parseElement = (
  source: string,
  pos: number,
  stack: OpenTag[]
): { element: ReactElement | null; pos: number } => {
  const tagRe = /<(\/)?([A-Za-z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g
  tagRe.lastIndex = pos
  const m = tagRe.exec(source)
  if (!m) return { element: null, pos }
  const [full, closing, tagName, attrRaw, selfClose] = m
  if (closing) {
    return { element: null, pos: tagRe.lastIndex }
  }
  const attrs = parseAttrs(attrRaw)
  const tag = tagName.toLowerCase()
  if (selfClose === '/') {
    return { element: build(tag, attrs, []), pos: tagRe.lastIndex }
  }
  if (SKIP_TAGS.has(tag)) {
    let cursor = tagRe.lastIndex
    let depth = 1
    const openRe = new RegExp(`<${tagName}(?=[\\s/>])|</${tagName}>`, 'g')
    openRe.lastIndex = cursor
    let om: RegExpExecArray | null
    while (depth > 0 && (om = openRe.exec(source)) !== null) {
      depth += om[0].startsWith('</') ? -1 : 1
      cursor = om.index + om[0].length
    }
    return { element: null, pos: cursor }
  }
  stack.push({ tag, attrs, text: '' })
  const children: ReactElement[] = []
  let cursor = tagRe.lastIndex
  const isTextual = tag === 'text' || tag === 'tspan'
  while (true) {
    tagRe.lastIndex = cursor
    const cm = tagRe.exec(source)
    if (!cm) break
    if (cm[1]) {
      if (cm[2].toLowerCase() === tag) {
        if (isTextual) {
          const chunk = source.slice(cursor, cm.index)
          if (chunk.trim()) {
            ;(stack[stack.length - 1] as OpenTag).text += decodeEntities(chunk)
          }
        }
        cursor = tagRe.lastIndex
        break
      }
      cursor = tagRe.lastIndex
      continue
    }
    const child = parseElement(source, cursor, stack)
    if (child.element) {
      children.push(cloneElement(child.element, { key: `${tag}-${children.length}` }))
    }
    cursor = child.pos
  }
  const open = stack.pop()!
  const element = build(tag, open.attrs, children, open.text)
  return { element, pos: cursor }
}

const el = (
  component: unknown,
  props: Record<string, unknown>,
  ...children: unknown[]
): ReactElement => {
  const clean: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(props)) {
    if (value !== undefined) clean[key] = value
  }
  return createElement(
    component as Parameters<typeof createElement>[0],
    clean as Record<string, never>,
    ...(children as [ReactNode])
  )
}

const build = (
  tag: string,
  attrs: Attrs,
  children: ReactElement[],
  text?: string
): ReactElement | null => {
  const a = attrs
  const transform = a.transform ? { transform: a.transform } : {}
  switch (tag) {
    case 'path':
      return el(Path, { d: a.d, ...paintProps(a), ...transform })
    case 'rect':
      return el(Rect, {
        x: num(a, 'x'),
        y: num(a, 'y'),
        width: num(a, 'width'),
        height: num(a, 'height'),
        rx: num(a, 'rx'),
        ry: num(a, 'ry'),
        ...paintProps(a),
        ...transform,
      })
    case 'circle':
      return el(Circle, {
        cx: num(a, 'cx'),
        cy: num(a, 'cy'),
        r: num(a, 'r'),
        ...paintProps(a),
        ...transform,
      })
    case 'ellipse':
      return el(Ellipse, {
        cx: num(a, 'cx'),
        cy: num(a, 'cy'),
        rx: num(a, 'rx'),
        ry: num(a, 'ry'),
        ...paintProps(a),
        ...transform,
      })
    case 'polyline':
      return el(Polyline, { points: a.points, ...paintProps(a), ...transform })
    case 'polygon':
      return el(Polygon, { points: a.points, ...paintProps(a), ...transform })
    case 'g':
      return el(G, { ...paintProps(a), ...transform }, ...children)
    case 'text':
    case 'tspan':
      return el(
        Text,
        {
          x: num(a, 'x'),
          y: num(a, 'y'),
          textAnchor: a['text-anchor'],
          dominantBaseline: a['dominant-baseline'],
          fill: a.fill !== 'none' ? a.fill : undefined,
          ...styleProps(a),
          ...transform,
        },
        ...(text ? [text] : [])
      )
    default:
      return null
  }
}

export type HydrographSvgDocument = {
  viewBox: string
  elements: ReactElement[]
}

export const decodeSvgDataUrl = (url: string): string | null => {
  const match = /^data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)$/.exec(
    url.trim()
  )
  if (!match) return null
  const b64 = match[1]
  try {
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(b64, 'base64').toString('utf8')
    }
    const bin = atob(b64)
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
    return new TextDecoder().decode(bytes)
  } catch {
    return null
  }
}

export const parseHydrographSvgDocument = (
  svgDataUrlOrMarkup: string
): HydrographSvgDocument | null => {
  const markup = svgDataUrlOrMarkup.startsWith('data:')
    ? decodeSvgDataUrl(svgDataUrlOrMarkup)
    : svgDataUrlOrMarkup
  if (!markup) return null
  const rootMatch = /<svg\b([^>]*)>/.exec(markup)
  if (!rootMatch) return null
  const rootAttrs = parseAttrs(rootMatch[1])
  const viewBox =
    rootAttrs.viewBox ?? `0 0 ${rootAttrs.width ?? '0'} ${rootAttrs.height ?? '0'}`
  try {
    const elements: ReactElement[] = []
    let cursor = rootMatch.index + rootMatch[0].length
    while (cursor < markup.length) {
      const child = parseElement(markup, cursor, [])
      if (!child.element) break
      elements.push(cloneElement(child.element, { key: `svg-${elements.length}` }))
      cursor = child.pos
      const next = markup.slice(cursor, cursor + 6)
      if (/^\s*<\/svg/.test(next)) break
    }
    return elements.length ? { viewBox, elements } : null
  } catch {
    return null
  }
}
