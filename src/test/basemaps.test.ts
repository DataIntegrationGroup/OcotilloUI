import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec'
import type { StyleSpecification } from 'maplibre-gl'
import { describe, expect, it } from 'vitest'
import {
  BASEMAPS,
  DEFAULT_TEXT_FONT,
  getBasemap,
  OPENFREEMAP_VECTOR_URL,
} from '@/basemaps'

const inlineStyles = BASEMAPS.filter(
  (basemap) => typeof basemap.style !== 'string'
).map((basemap) => [basemap.id, basemap.style as StyleSpecification] as const)

const tileUrls = (style: StyleSpecification) =>
  Object.values(style.sources).flatMap((source) =>
    'tiles' in source && source.tiles ? source.tiles : []
  )

describe('basemaps', () => {
  it('does not use the retired USGSImageryTopo service (BDMS-1680)', () => {
    for (const basemap of BASEMAPS) {
      expect(JSON.stringify(basemap)).not.toContain('USGSImageryTopo')
    }
  })

  it.each(inlineStyles)('%s is a valid MapLibre style', (_id, style) => {
    expect(validateStyleMin(style)).toEqual([])
  })

  it.each(inlineStyles)(
    '%s asks only for fonts OpenFreeMap serves',
    (_id, style) => {
      for (const layer of style.layers) {
        if (layer.type === 'symbol') {
          expect(layer.layout?.['text-font']).toEqual(DEFAULT_TEXT_FONT)
        }
      }
    }
  )

  describe('Satellite + Labels', () => {
    const basemap = getBasemap('satellite-labels')
    const style = basemap.style as StyleSpecification

    it('keeps its id, so a saved preference still resolves to it', () => {
      expect(basemap.id).toBe('satellite-labels')
      expect(basemap.title).toBe('Satellite + Labels')
    })

    it('draws USGS imagery under OpenFreeMap labels', () => {
      expect(tileUrls(style)).toEqual([
        expect.stringContaining('/USGSImageryOnly/MapServer/tile/'),
      ])
      expect(style.sources.openmaptiles).toMatchObject({
        type: 'vector',
        url: OPENFREEMAP_VECTOR_URL,
      })

      const [bottom, ...overlays] = style.layers
      expect(bottom.type).toBe('raster')
      expect(overlays.some((layer) => layer.type === 'symbol')).toBe(true)
      for (const layer of overlays) {
        expect('source' in layer && layer.source).toBe('openmaptiles')
      }
    })

    it('renders a live thumbnail instead of a label-free static tile', () => {
      expect(basemap.previewUrl).toBeUndefined()
    })
  })
})
