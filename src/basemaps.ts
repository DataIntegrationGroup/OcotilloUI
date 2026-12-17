import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl'

/**
 * Basemap catalog for MapLibre.
 *
 * Every source here is key-free and openly licensed: OpenFreeMap serves the
 * vector styles and tiles, and the USGS National Map serves the imagery and
 * topographic raster tiles. Nothing in this file requires an account, an access token, or
 * an environment variable.
 */

const OPENFREEMAP_HOST = 'https://tiles.openfreemap.org'
const USGS_HOST = 'https://basemap.nationalmap.gov/arcgis/rest/services'

/**
 * OpenFreeMap's glyph endpoint. Raster styles need this declared explicitly:
 * a raster-only style has no glyphs of its own, and the app layers symbol
 * layers with text labels on top of whichever basemap is active.
 */
export const GLYPHS_URL = `${OPENFREEMAP_HOST}/fonts/{fontstack}/{range}.pbf`

/**
 * OpenFreeMap serves the Noto Sans stack, not MapLibre's built-in default of
 * "Open Sans Regular". Any symbol layer the app adds must ask for this
 * explicitly or its glyph requests 404 and the labels never draw.
 */
export const DEFAULT_TEXT_FONT = ['Noto Sans Regular']

/**
 * OpenFreeMap's OpenMapTiles-schema vector tiles (a TileJSON URL). The
 * "Satellite + Labels" basemap draws its labels from these.
 */
export const OPENFREEMAP_VECTOR_URL = `${OPENFREEMAP_HOST}/planet`

const OPENMAPTILES_ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener noreferrer">&copy; OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>'

const USGS_ATTRIBUTION =
  '<a href="https://www.usgs.gov/programs/national-geospatial-program/national-map" target="_blank" rel="noopener noreferrer">USGS The National Map</a>'

const openFreeMapStyle = (name: string) => `${OPENFREEMAP_HOST}/styles/${name}`

const usgsTileUrl = (service: string) =>
  `${USGS_HOST}/${service}/MapServer/tile/{z}/{y}/{x}`

/**
 * A single representative tile used as the selector thumbnail. Zoom 6 over
 * central New Mexico — the same framing the previous Mapbox static previews
 * used. ArcGIS tile paths are {z}/{row}/{col}, so y precedes x.
 */
const usgsPreviewUrl = (service: string) =>
  `${USGS_HOST}/${service}/MapServer/tile/6/25/13`

/**
 * Wraps a USGS raster tile service in a minimal MapLibre style. `maxzoom` is
 * the deepest level the service caches; MapLibre overzooms past it rather than
 * requesting tiles that would 404.
 */
const usgsRasterStyle = (
  service: string,
  maxzoom: number
): StyleSpecification => ({
  version: 8,
  glyphs: GLYPHS_URL,
  sources: {
    [service]: {
      type: 'raster',
      tiles: [usgsTileUrl(service)],
      tileSize: 256,
      maxzoom,
      attribution: USGS_ATTRIBUTION,
    },
  },
  layers: [
    {
      id: service,
      type: 'raster',
      source: service,
    },
  ],
})

const LABELS_SOURCE = 'openmaptiles'

/** Prefer the Latin name so labels never fall back to a script with no glyphs. */
const LABEL_TEXT: ExpressionSpecification = [
  'coalesce',
  ['get', 'name:latin'],
  ['get', 'name'],
]

/** Light text on a dark halo reads against both bright and dark imagery. */
const LABEL_PAINT = {
  'text-color': '#ffffff',
  'text-halo-color': 'rgba(0, 0, 0, 0.85)',
  'text-halo-width': 1.4,
}

const WATER_LABEL_PAINT = { ...LABEL_PAINT, 'text-color': '#cfe8ff' }

/**
 * Boundary, road and place-name layers drawn over imagery, from OpenFreeMap's
 * vector tiles. USGS retired its own imagery-with-labels service,
 * USGSImageryTopo, after 2026-11-16 (BDMS-1680), so labels now come from here.
 */
const imageryLabelLayers = (): StyleSpecification['layers'] => [
  {
    id: 'labels-boundary-county',
    type: 'line',
    source: LABELS_SOURCE,
    'source-layer': 'boundary',
    minzoom: 7,
    filter: [
      'all',
      ['==', ['get', 'admin_level'], 6],
      ['!=', ['get', 'maritime'], 1],
    ],
    paint: {
      'line-color': 'rgba(255, 255, 255, 0.45)',
      'line-width': 0.8,
      'line-dasharray': [3, 2],
    },
  },
  {
    id: 'labels-boundary-state',
    type: 'line',
    source: LABELS_SOURCE,
    'source-layer': 'boundary',
    filter: [
      'all',
      ['<=', ['get', 'admin_level'], 4],
      ['!=', ['get', 'maritime'], 1],
    ],
    paint: {
      'line-color': 'rgba(255, 255, 255, 0.75)',
      'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.8, 10, 1.6],
    },
  },
  {
    id: 'labels-road-major',
    type: 'line',
    source: LABELS_SOURCE,
    'source-layer': 'transportation',
    minzoom: 6,
    filter: [
      'match',
      ['get', 'class'],
      ['motorway', 'trunk', 'primary', 'secondary'],
      true,
      false,
    ],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': 'rgba(255, 221, 120, 0.7)',
      'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 14, 2.5],
    },
  },
  {
    id: 'labels-water-name-line',
    type: 'symbol',
    source: LABELS_SOURCE,
    'source-layer': 'water_name',
    minzoom: 9,
    filter: [
      'match',
      ['geometry-type'],
      ['LineString', 'MultiLineString'],
      true,
      false,
    ],
    layout: {
      'text-field': LABEL_TEXT,
      'text-font': DEFAULT_TEXT_FONT,
      'text-size': 11,
      'symbol-placement': 'line',
    },
    paint: WATER_LABEL_PAINT,
  },
  {
    id: 'labels-water-name-point',
    type: 'symbol',
    source: LABELS_SOURCE,
    'source-layer': 'water_name',
    minzoom: 9,
    filter: ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false],
    layout: {
      'text-field': LABEL_TEXT,
      'text-font': DEFAULT_TEXT_FONT,
      'text-size': 11,
    },
    paint: WATER_LABEL_PAINT,
  },
  {
    id: 'labels-road-name',
    type: 'symbol',
    source: LABELS_SOURCE,
    'source-layer': 'transportation_name',
    minzoom: 11,
    filter: [
      'match',
      ['get', 'class'],
      ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'],
      true,
      false,
    ],
    layout: {
      'text-field': LABEL_TEXT,
      'text-font': DEFAULT_TEXT_FONT,
      'text-size': 11,
      'symbol-placement': 'line',
    },
    paint: LABEL_PAINT,
  },
  {
    id: 'labels-place',
    type: 'symbol',
    source: LABELS_SOURCE,
    'source-layer': 'place',
    filter: [
      'match',
      ['get', 'class'],
      ['state', 'city', 'town', 'village', 'hamlet'],
      true,
      false,
    ],
    layout: {
      'text-field': LABEL_TEXT,
      'text-font': DEFAULT_TEXT_FONT,
      'text-size': [
        'match',
        ['get', 'class'],
        'state',
        14,
        'city',
        14,
        'town',
        12,
        11,
      ],
      'text-transform': [
        'match',
        ['get', 'class'],
        'state',
        'uppercase',
        'none',
      ],
      'text-letter-spacing': ['match', ['get', 'class'], 'state', 0.15, 0],
      'text-max-width': 8,
    },
    paint: LABEL_PAINT,
  },
]

/**
 * USGS imagery with OpenFreeMap boundaries, roads and place names on top.
 * Keeps the `satellite-labels` id, so a saved preference for it still works.
 */
const usgsImageryWithLabelsStyle = (): StyleSpecification => {
  const imagery = usgsRasterStyle('USGSImageryOnly', 16)
  return {
    ...imagery,
    sources: {
      ...imagery.sources,
      [LABELS_SOURCE]: {
        type: 'vector',
        url: OPENFREEMAP_VECTOR_URL,
        attribution: OPENMAPTILES_ATTRIBUTION,
      },
    },
    layers: [...imagery.layers, ...imageryLabelLayers()],
  }
}

export interface BasemapDefinition {
  /** Stable key persisted in component state and analytics. */
  id: string
  title: string
  /** A style URL for vector basemaps, or an inline style for raster ones. */
  style: string | StyleSpecification
  /**
   * Static thumbnail for the selector. Raster basemaps can point at a single
   * tile; vector basemaps have no static endpoint and render a live preview.
   */
  previewUrl?: string
}

export const BASEMAPS: BasemapDefinition[] = [
  { id: 'light', title: 'Light', style: openFreeMapStyle('positron') },
  { id: 'dark', title: 'Dark', style: openFreeMapStyle('dark') },
  { id: 'streets', title: 'Streets', style: openFreeMapStyle('bright') },
  { id: 'detailed', title: 'Detailed', style: openFreeMapStyle('liberty') },
  {
    id: 'satellite',
    title: 'Satellite',
    style: usgsRasterStyle('USGSImageryOnly', 16),
    previewUrl: usgsPreviewUrl('USGSImageryOnly'),
  },
  {
    id: 'satellite-labels',
    title: 'Satellite + Labels',
    // No static tile shows the labels, so the selector renders a live preview.
    style: usgsImageryWithLabelsStyle(),
  },
  {
    id: 'topo',
    title: 'Topographic',
    style: usgsRasterStyle('USGSTopo', 16),
    previewUrl: usgsPreviewUrl('USGSTopo'),
  },
  {
    id: 'shaded-relief',
    title: 'Shaded Relief',
    style: usgsRasterStyle('USGSShadedReliefOnly', 15),
    previewUrl: usgsPreviewUrl('USGSShadedReliefOnly'),
  },
]

export const LIGHT_BASEMAP_ID = 'light'
export const DARK_BASEMAP_ID = 'dark'
export const DEFAULT_BASEMAP_ID = LIGHT_BASEMAP_ID

/** The basemap that tracks the app's color mode, keyed by that mode. */
export const THEMED_BASEMAP_IDS = {
  light: LIGHT_BASEMAP_ID,
  dark: DARK_BASEMAP_ID,
} as const

const BASEMAPS_BY_ID = new Map(BASEMAPS.map((basemap) => [basemap.id, basemap]))

export const getBasemap = (id: string): BasemapDefinition =>
  BASEMAPS_BY_ID.get(id) ?? BASEMAPS_BY_ID.get(DEFAULT_BASEMAP_ID)!

export const getBasemapStyle = (id: string) => getBasemap(id).style
