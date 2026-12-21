import { describe, expect, it } from 'vitest'
import { parseHydrographSvgDocument } from '@/components/pdf/fieldCompilation/hydrographSvg'

describe('parseHydrographSvgDocument', () => {
  it('keeps text x/y attributes and assigns stable React keys', () => {
    const svg = [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">',
      '<g transform="translate(0 2)">',
      '<rect x="0" y="0" width="10" height="10" fill="#fff"/>',
      '<text transform="translate(10 4)" x="2" y="7.5" dominant-baseline="central" fill="#111">Hello</text>',
      '</g>',
      '</svg>',
    ].join('')
    const doc = parseHydrographSvgDocument(svg)
    expect(doc?.viewBox).toBe('0 0 100 50')
    expect(doc?.elements[0].key).toBe('svg-0')
    const g = doc?.elements[0] as any
    expect(g.props.children).toHaveLength(2)
    expect(g.props.children[0].key).toBe('g-0')
    const text = g.props.children[1]
    expect(text.key).toBe('g-1')
    expect(text.props.x).toBe(2)
    expect(text.props.y).toBe(7.5)
    expect(text.props.children).toBe('Hello')
  })
})
