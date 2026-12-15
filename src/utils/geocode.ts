import axios from 'axios'

import { getAccessToken } from '@/providers/authentik-provider'
import { settings } from '@/settings'
import { fetchConfig } from '@/utils/ApiFetch'
import { ApiUriBuilder } from '@/utils/ApiUriBuilder'

/**
 * Forward geocoding against Photon, komoot's OpenStreetMap-backed search.
 *
 * Photon is key-free, like every other tile and data source in `basemaps.ts`,
 * and unlike Nominatim its usage policy permits search-as-you-type. Results
 * are OpenStreetMap data, so anything user-facing owes an "© OpenStreetMap
 * contributors" credit.
 */
const PHOTON_URL = 'https://photon.komoot.io/api'

/** Photon has no country filter, so US results are selected client side. */
const COUNTRY_CODE = 'us'

/** The subset of Photon's `properties` payload this module reads. */
export type PhotonProperties = {
  osm_id?: number | string
  osm_type?: string
  name?: string
  housenumber?: string
  street?: string
  city?: string
  district?: string
  locality?: string
  county?: string
  state?: string
  postcode?: string
  countrycode?: string
  /** Photon's own classification: city, county, state, street, house, … */
  type?: string
  extent?: unknown
}

export type PhotonFeature = {
  geometry?: { type?: string; coordinates?: unknown }
  properties?: PhotonProperties
}

/** Where a row came from: the map credits each one differently. */
export type GeocodeSource = 'photon' | 'census'

/**
 * How exact the row is. `address` is a row whose label begins with a house
 * number, `street` a street with no house number, `place` a city, county,
 * locality, POI, or anything else, and `interpolated` a Census address: Census
 * matches an address range on a TIGER line, so it is approximate by nature and
 * exposes no accuracy field to calibrate against.
 */
export type GeocodePrecision = 'address' | 'street' | 'place' | 'interpolated'

export type GeocodeResult = {
  id: string
  label: string
  center: [number, number]
  bbox?: [number, number, number, number]
  source: GeocodeSource
  precision: GeocodePrecision
}

const isLonLat = (value: unknown): value is [number, number] =>
  Array.isArray(value) &&
  typeof value[0] === 'number' &&
  typeof value[1] === 'number'

/**
 * Photon reports `extent` as [minLon, maxLat, maxLon, minLat] — north and
 * south are swapped relative to the [west, south, east, north] order that
 * MapLibre's `fitBounds` expects.
 */
const toBbox = (
  extent: unknown
): [number, number, number, number] | undefined => {
  if (
    !Array.isArray(extent) ||
    extent.length !== 4 ||
    !extent.every((entry) => typeof entry === 'number')
  ) {
    return undefined
  }

  const [west, north, east, south] = extent as number[]
  return [west, south, east, north]
}

/**
 * Photon returns address components rather than a single formatted string, so
 * the display label is composed here: the most specific name first, then the
 * containing place, state, and postcode, skipping repeats.
 */
const buildLabel = (properties: PhotonProperties | undefined): string => {
  const street = properties?.street
    ? [properties?.housenumber, properties.street].filter(Boolean).join(' ')
    : undefined
  const primary = properties?.name ?? street ?? properties?.postcode

  if (!primary) return ''

  const parts = [
    primary,
    properties?.name ? street : undefined,
    properties?.city ?? properties?.district ?? properties?.locality,
    properties?.county,
    properties?.state,
    properties?.postcode,
  ]

  const seen = new Set<string>()
  return parts
    .filter((part): part is string => Boolean(part))
    .filter((part) => {
      if (seen.has(part)) return false
      seen.add(part)
      return true
    })
    .join(', ')
}

/**
 * A query like "socorro" matches both the city and the county, and both
 * compose to the same label. Where that happens, Photon's own classification
 * is appended so the two rows are told apart.
 */
const disambiguate = (
  entries: { result: GeocodeResult; kind?: string }[]
): GeocodeResult[] => {
  const labelCounts = new Map<string, number>()
  for (const { result } of entries) {
    labelCounts.set(result.label, (labelCounts.get(result.label) ?? 0) + 1)
  }

  return entries.map(({ result, kind }) =>
    kind && (labelCounts.get(result.label) ?? 0) > 1
      ? { ...result, label: `${result.label} (${kind})` }
      : result
  )
}

export const normalizePhotonFeatures = (
  features: readonly PhotonFeature[] | null | undefined
): GeocodeResult[] => {
  if (!Array.isArray(features)) return []

  const entries = features.flatMap((feature, index) => {
    const center = feature?.geometry?.coordinates
    if (!isLonLat(center)) return []

    const properties = feature?.properties
    if (String(properties?.countrycode ?? '').toLowerCase() !== COUNTRY_CODE) {
      return []
    }

    const label = buildLabel(properties)
    if (!label) return []

    const bbox = toBbox(properties?.extent)

    return [
      {
        result: {
          id: `${properties?.osm_type ?? 'x'}${properties?.osm_id ?? ''}-${index}`,
          label,
          center: [center[0], center[1]] as [number, number],
          ...(bbox ? { bbox } : {}),
          source: 'photon' as const,
          // Precision by what the row is, not by the label's first character:
          // "87801, New Mexico" and "7-Eleven" both begin with a digit without
          // being addresses, so a house number in Photon's own payload is the
          // only proof of one. A street row is a street; anything else without
          // a house number is a place.
          precision:
            properties?.type === 'street'
              ? ('street' as const)
              : properties?.housenumber
                ? ('address' as const)
                : ('place' as const),
        },
        kind: properties?.type,
      },
    ]
  })

  return disambiguate(entries)
}

/**
 * Forward geocode a free-text place query (address, town, landmark, ZIP).
 * Results are biased toward the current map center when `proximity` is given.
 */
export const geocodePlaces = async (
  query: string,
  options: {
    proximity?: [number, number]
    limit?: number
    signal?: AbortSignal
  } = {}
): Promise<GeocodeResult[]> => {
  const trimmed = query.trim()
  if (!trimmed) return []

  const limit = options.limit ?? 5

  const response = await axios.get(PHOTON_URL, {
    params: {
      q: trimmed,
      lang: 'en',
      // Over-fetch so the client-side US filter can still fill the list.
      limit: limit * 3,
      ...(options.proximity
        ? { lon: options.proximity[0], lat: options.proximity[1] }
        : {}),
    },
    signal: options.signal,
  })

  return normalizePhotonFeatures(response.data?.features).slice(0, limit)
}

// ---------------------------------------------------------------------------
// Census
//
// Census' `onelineaddress` service is the one authoritative address match this
// app can reach, but it sends no `Access-Control-Allow-Origin`, so the browser
// cannot call it. The API proxies it at `/geocode/address` and answers
// `{"match": … | null}`; everything below trusts exactly that shape.
// ---------------------------------------------------------------------------

/** One and a half seconds: past this the user has already read Photon's list. */
const CENSUS_TIMEOUT_MS = 1500

/**
 * A digit-leading query is the only kind worth a Census call: "3308 N Fowler"
 * is an address, while "87801" or "Socorro" is not. A bare house number
 * ("100") is excluded on purpose — Census answers those with nothing a map can
 * use, and the extra request would only add latency.
 */
const DIGIT_LEADING = /^\s*\d+[A-Za-z]?\s+\S/

export const isDigitLeading = (query: string): boolean =>
  DIGIT_LEADING.test(query)

type CensusQueryResponse = {
  match?: { label?: unknown; center?: unknown } | null
}

/** Reduce the proxy's `{"match": …}` body to a result, or null when unmatched. */
export const normalizeCensusMatch = (
  payload: unknown
): GeocodeResult | null => {
  const match = (payload as CensusQueryResponse | null | undefined)?.match
  if (!match || typeof match.label !== 'string' || !match.label.trim()) {
    return null
  }

  const center = match.center
  if (!isLonLat(center)) return null

  return {
    id: `census-${center[0]}-${center[1]}`,
    label: match.label,
    center: [center[0], center[1]],
    source: 'census',
    precision: 'interpolated',
  }
}

/**
 * Ask the API for one address. Never throws: a missing token, a 5xx, a timeout
 * and a malformed body all mean "Census has nothing", and Photon's list still
 * has to render.
 */
export const fetchCensusMatch = async (
  query: string,
  signal?: AbortSignal
): Promise<GeocodeResult | null> => {
  if (signal?.aborted) return null

  const controller = new AbortController()
  const abort = () => controller.abort()
  signal?.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(abort, CENSUS_TIMEOUT_MS)

  try {
    const accessToken = await getAccessToken()
    if (!accessToken) return null

    const url = new ApiUriBuilder(settings.ocotillo_api_url)
      .setEndpoint('geocode/address')
      .addParam('q', query)
      .build()

    const response = await fetch(url, {
      ...fetchConfig(accessToken),
      signal: controller.signal,
    })
    if (!response.ok) return null

    return normalizeCensusMatch(await response.json())
  } catch {
    return null
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}

// ---------------------------------------------------------------------------
// Merging
// ---------------------------------------------------------------------------

const STREET_SUFFIXES = new Set([
  'st',
  'street',
  'ave',
  'avenue',
  'rd',
  'road',
  'blvd',
  'boulevard',
  'dr',
  'drive',
  'ln',
  'lane',
  'ct',
  'court',
  'pl',
  'place',
  'cir',
  'cr',
  'circle',
  'trl',
  'trail',
  'hwy',
  'highway',
])

/**
 * Compass words, single- and double-letter quadrants alike: OSM spells them out
 * ("North", "Southeast") while Census abbreviates them ("N", "SE").
 */
const DIRECTIONAL_WORDS = new Set([
  'n',
  's',
  'e',
  'w',
  'north',
  'south',
  'east',
  'west',
  'ne',
  'nw',
  'se',
  'sw',
  'northeast',
  'northwest',
  'southeast',
  'southwest',
])

/**
 * Words census abbreviates but that are part of the street name, not a suffix:
 * "Cam Bajo" and "Camino Bajo" are the same street.
 */
const STREET_WORD_ALIASES: Record<string, string> = {
  cam: 'camino',
}

/** Census labels carry the postal code; Photon labels carry the full name. */
const STATE_ABBREVIATIONS = new Set([
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI',
  'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD', 'MA', 'MI', 'MN',
  'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH',
  'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA',
  'WV', 'WI', 'WY',
])

const STATE_NAMES: Record<string, string> = {
  alabama: 'AL',
  alaska: 'AK',
  arizona: 'AZ',
  arkansas: 'AR',
  california: 'CA',
  colorado: 'CO',
  connecticut: 'CT',
  delaware: 'DE',
  'district of columbia': 'DC',
  florida: 'FL',
  georgia: 'GA',
  hawaii: 'HI',
  idaho: 'ID',
  illinois: 'IL',
  indiana: 'IN',
  iowa: 'IA',
  kansas: 'KS',
  kentucky: 'KY',
  louisiana: 'LA',
  maine: 'ME',
  maryland: 'MD',
  massachusetts: 'MA',
  michigan: 'MI',
  minnesota: 'MN',
  mississippi: 'MS',
  missouri: 'MO',
  montana: 'MT',
  nebraska: 'NE',
  nevada: 'NV',
  'new hampshire': 'NH',
  'new jersey': 'NJ',
  'new mexico': 'NM',
  'new york': 'NY',
  'north carolina': 'NC',
  'north dakota': 'ND',
  ohio: 'OH',
  oklahoma: 'OK',
  oregon: 'OR',
  pennsylvania: 'PA',
  'rhode island': 'RI',
  'south carolina': 'SC',
  'south dakota': 'SD',
  tennessee: 'TN',
  texas: 'TX',
  utah: 'UT',
  vermont: 'VT',
  virginia: 'VA',
  washington: 'WA',
  'west virginia': 'WV',
  wisconsin: 'WI',
  wyoming: 'WY',
}

/**
 * The state a label names, as a two-letter code, or null. Scanned from the end
 * because a city called Washington or Las Vegas appears earlier in the label
 * than the state that contains it.
 */
const stateOf = (label: string): string | null => {
  const parts = label
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .reverse()

  for (const part of parts) {
    if (part.length === 2 && STATE_ABBREVIATIONS.has(part)) return part
    const name = STATE_NAMES[part.toLowerCase()]
    if (name) return name
  }

  return null
}

/**
 * "N FOWLER ST", "Fowler Street" and "North Fowler Street" reduce to "fowler".
 * A direction word that is the whole name is kept, so "Avenue E" is "e" and
 * not the empty string, while "Avenue A" stays "a".
 */
const normalizeStreetName = (value: string): string => {
  const words = value
    .toLowerCase()
    .replace(/[.,]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => STREET_WORD_ALIASES[word] ?? word)
    .filter((word) => !STREET_SUFFIXES.has(word))

  const named = words.filter((word) => !DIRECTIONAL_WORDS.has(word))
  if (named.length > 0) return named.join(' ')

  return words[words.length - 1] ?? ''
}

/** The street part of a label: everything before the first comma. */
const streetSegment = (label: string): string =>
  label.split(',')[0]?.trim() ?? ''

const startsWithHouseNumber = (segment: string): boolean =>
  /^\s*\d/.test(segment)

const censusStreetName = (label: string): string =>
  normalizeStreetName(streetSegment(label).replace(/^\s*\d+[A-Za-z]?\s+/, ''))

/**
 * The locality a label names: the part after the street. Both sources order
 * labels most-specific first, so this is the city when they have one. A state
 * abbreviation or a postcode in that slot means the label names no locality,
 * and the row therefore cannot be tied to a Census city.
 */
const localityOf = (label: string): string | null => {
  const candidate = label
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)[1]

  if (!candidate) return null
  if (/^[A-Z]{2}$/.test(candidate) || /^\d{5}(-\d{4})?$/.test(candidate)) {
    return null
  }

  return candidate
    .toLowerCase()
    .replace(/[.,]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .join(' ')
}

/**
 * Prepend the Census match, then drop only the Photon row it clearly duplicates:
 * a street result with no house number whose street name reduces to the same
 * words *and* whose label names the same locality in the same state. Anything
 * less certain — a house row, a different name, a different or missing city or
 * state, an unreadable label — keeps both, because a missing address is worse
 * than a repeated one.
 */
export const mergeGeocodeResults = (
  census: GeocodeResult | null,
  photon: readonly GeocodeResult[],
  limit: number
): GeocodeResult[] => {
  if (!census) return photon.slice(0, limit)

  const censusStreet = censusStreetName(census.label)
  const censusLocality = localityOf(census.label)
  const censusState = stateOf(census.label)

  const remaining = photon.filter((result) => {
    if (result.precision !== 'street') return true

    const segment = streetSegment(result.label)
    if (startsWithHouseNumber(segment)) return true
    if (!censusStreet) return true
    if (normalizeStreetName(segment) !== censusStreet) return true

    // A matching street name is not enough: "N Avenue A" exists in more than
    // one town, and "Main Street, Las Vegas" exists in two states. Drop the
    // Photon row only when both labels name the same locality in the same
    // state; if either is missing, keep both, because a repeated row is
    // cheaper than a deleted address.
    const photonLocality = localityOf(result.label)
    const photonState = stateOf(result.label)

    return !(
      censusLocality &&
      photonLocality &&
      censusLocality === photonLocality &&
      censusState &&
      photonState &&
      censusState === photonState
    )
  })

  return [census, ...remaining].slice(0, limit)
}

/**
 * Forward geocode a free-text place query.
 *
 * Photon always answers; Census is added and raced against a 1.5 s timer only
 * for digit-leading queries, because it is the only source that resolves the
 * addresses Photon's street-only data misses. The two go out in parallel and
 * are merged, never rendered progressively.
 */
export const searchPlaces = async (
  query: string,
  options: {
    proximity?: [number, number]
    limit?: number
    signal?: AbortSignal
  } = {}
): Promise<GeocodeResult[]> => {
  const trimmed = query.trim()
  if (!trimmed) return []

  const limit = options.limit ?? 5

  const [photon, census] = await Promise.allSettled([
    geocodePlaces(trimmed, { ...options, limit }),
    isDigitLeading(trimmed)
      ? fetchCensusMatch(trimmed, options.signal)
      : Promise.resolve(null),
  ])

  const censusResult = census.status === 'fulfilled' ? census.value : null

  // Both sources down is a broken search; one down is a thinner list.
  if (photon.status === 'rejected' && !censusResult) throw photon.reason

  const photonResults = photon.status === 'fulfilled' ? photon.value : []

  return mergeGeocodeResults(censusResult, photonResults, limit)
}
