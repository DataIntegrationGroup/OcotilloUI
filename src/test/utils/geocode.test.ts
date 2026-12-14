import { readFileSync } from 'node:fs'

import axios from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  type GeocodeResult,
  isDigitLeading,
  mergeGeocodeResults,
  normalizeCensusMatch,
  normalizePhotonFeatures,
  type PhotonFeature,
  type PhotonProperties,
  searchPlaces,
} from '@/utils/geocode'

vi.mock('axios', () => ({ default: { get: vi.fn() } }))

const axiosGet = vi.mocked(axios.get)
const fetchMock = vi.fn()

const feature = (
  properties: PhotonProperties,
  coordinates = [-106.9, 34.06]
): PhotonFeature => ({
  geometry: { type: 'Point', coordinates },
  properties: { countrycode: 'US', ...properties },
})

describe('normalizePhotonFeatures', () => {
  it('composes a label from Photon address components', () => {
    const results = normalizePhotonFeatures([
      feature({
        osm_type: 'N',
        osm_id: 1,
        housenumber: '801',
        street: 'Leroy Place',
        city: 'Socorro',
        state: 'New Mexico',
        postcode: '87801',
      }),
    ])

    expect(results).toHaveLength(1)
    expect(results[0].label).toBe('801 Leroy Place, Socorro, New Mexico, 87801')
    expect(results[0].center).toEqual([-106.9, 34.06])
  })

  it('reorders the Photon extent into west/south/east/north', () => {
    const [result] = normalizePhotonFeatures([
      feature({
        osm_type: 'R',
        osm_id: 2,
        name: 'Socorro',
        state: 'New Mexico',
        extent: [-106.95, 34.1, -106.83, 34.0],
      }),
    ])

    expect(result.bbox).toEqual([-106.95, 34.0, -106.83, 34.1])
  })

  it('drops repeated components from the label', () => {
    const [result] = normalizePhotonFeatures([
      feature({ name: 'Socorro', city: 'Socorro', state: 'New Mexico' }),
    ])

    expect(result.label).toBe('Socorro, New Mexico')
  })

  it('appends the Photon type when two results share a label', () => {
    const results = normalizePhotonFeatures([
      feature({ name: 'Socorro', state: 'New Mexico', type: 'city' }),
      feature({ name: 'Socorro', state: 'New Mexico', type: 'county' }),
      feature({ name: 'Magdalena', state: 'New Mexico', type: 'city' }),
    ])

    expect(results.map((result) => result.label)).toEqual([
      'Socorro, New Mexico (city)',
      'Socorro, New Mexico (county)',
      'Magdalena, New Mexico',
    ])
  })

  it('skips non-US results, coordinate-less features, and bad input', () => {
    const results = normalizePhotonFeatures([
      feature({ name: 'Socorro', countrycode: 'ES' }),
      { properties: { countrycode: 'US', name: 'No geometry' } },
      feature({ postcode: undefined, name: undefined, street: undefined }),
    ])

    expect(results).toEqual([])
    expect(normalizePhotonFeatures(undefined)).toEqual([])
  })
})

// ------------------------------------------------------------------ source
describe('Photon precision', () => {
  it('marks a house row with a number as an address', () => {
    const [house] = normalizePhotonFeatures([
      feature({ housenumber: '801', street: 'Leroy Place', type: 'house' }),
    ])

    expect(house.source).toBe('photon')
    expect(house.precision).toBe('address')
  })

  it('marks a street row as a street', () => {
    const [street] = normalizePhotonFeatures([
      feature({ name: 'Leroy Place', type: 'street' }),
    ])

    expect(street.precision).toBe('street')
  })

  it('marks a city row as a place', () => {
    const [city] = normalizePhotonFeatures([
      feature({ name: 'Socorro', state: 'New Mexico', type: 'city' }),
    ])

    expect(city.precision).toBe('place')
  })

  it('marks a county row as a place', () => {
    const [county] = normalizePhotonFeatures([
      feature({ name: 'Socorro', state: 'New Mexico', type: 'county' }),
    ])

    expect(county.precision).toBe('place')
  })

  it('marks a ZIP row as a place, not an address', () => {
    const [zip] = normalizePhotonFeatures([
      feature({ postcode: '87801', state: 'New Mexico', type: 'postcode' }),
    ])

    expect(zip.precision).toBe('place')
  })

  it('marks a numeric name without a house number as a place', () => {
    const [store] = normalizePhotonFeatures([
      feature({ name: '7-Eleven', city: 'Socorro', state: 'New Mexico' }),
    ])

    expect(store.precision).toBe('place')
  })

  it('marks a named POI without a house number as a place', () => {
    const [poi] = normalizePhotonFeatures([
      feature({ name: 'Socorro High School', type: 'house' }),
    ])

    expect(poi.precision).toBe('place')
  })
})

describe('isDigitLeading', () => {
  it.each([
    ['3308 N Fowler St, Hobbs, NM', true],
    ['  1400 N Avenue A', true],
    ['100 Main', true],
    ['12A Main St', true],
    ['87801', false],
    ['100', false],
    ['Socorro', false],
    ['N Fowler St', false],
  ])('%s -> %s', (query, expected) => {
    expect(isDigitLeading(query)).toBe(expected)
  })
})

// ------------------------------------------------------------------ census
describe('normalizeCensusMatch', () => {
  it('reads the label and centre the proxy returns', () => {
    const result = normalizeCensusMatch({
      match: {
        label: '3308 N FOWLER ST, HOBBS, NM, 88240',
        center: [-103.134427, 32.749044],
        source: 'census',
        precision: 'interpolated',
      },
    })

    expect(result).toMatchObject({
      label: '3308 N FOWLER ST, HOBBS, NM, 88240',
      center: [-103.134427, 32.749044],
      source: 'census',
      precision: 'interpolated',
    })
    expect(result?.id).toBe('census--103.134427-32.749044')
  })

  it('returns null for no match or a broken body', () => {
    expect(normalizeCensusMatch({ match: null })).toBeNull()
    expect(normalizeCensusMatch({})).toBeNull()
    expect(normalizeCensusMatch(null)).toBeNull()
    expect(
      normalizeCensusMatch({ match: { label: 'nowhere', center: 'x' } })
    ).toBeNull()
  })
})

// ------------------------------------------------------------------ merge
const censusRow = (label: string): GeocodeResult => ({
  id: 'census-1',
  label,
  center: [-103.13, 32.74],
  source: 'census',
  precision: 'interpolated',
})

const photonRow = (
  label: string,
  precision: GeocodeResult['precision']
): GeocodeResult => ({
  id: `photon-${label}`,
  label,
  center: [-103.2, 32.7],
  source: 'photon',
  precision,
})

describe('mergeGeocodeResults', () => {
  it('prepends the Census row', () => {
    const merged = mergeGeocodeResults(
      censusRow('3308 N FOWLER ST, HOBBS, NM, 88240'),
      [photonRow('Hobbs, New Mexico', 'address')],
      5
    )

    expect(merged.map((row) => row.source)).toEqual(['census', 'photon'])
  })

  it('drops a street row that is the same street, whatever the suffix', () => {
    const merged = mergeGeocodeResults(
      censusRow('3308 N FOWLER ST, HOBBS, NM, 88240'),
      [photonRow('North Fowler Street, Hobbs, New Mexico', 'street')],
      5
    )

    expect(merged).toHaveLength(1)
    expect(merged[0].source).toBe('census')
  })

  it('treats spelled-out OSM street names as the same street', () => {
    const cases: [string, string][] = [
      [
        '1 DARTMOUTH SE, RIO RANCHO, NM, 87124',
        'Dartmouth Drive Southeast, Rio Rancho, New Mexico',
      ],
      ['2 CAM BAJO, ESPANOLA, NM, 87532', 'Camino Bajo, Espanola, New Mexico'],
      [
        '5 CHISHOLM TRL, RUIDOSO, NM, 88345',
        'Chisholm Trail, Ruidoso, New Mexico',
      ],
      [
        '7 BARCELONA CR, ALBUQUERQUE, NM, 87111',
        'Barcelona Circle, Albuquerque, New Mexico',
      ],
      [
        '9 HISTORIC HWY 66, GALLUP, NM, 87301',
        'West Historic Highway 66, Gallup, New Mexico',
      ],
    ]

    for (const [censusLabel, photonLabel] of cases) {
      const merged = mergeGeocodeResults(
        censusRow(censusLabel),
        [photonRow(photonLabel, 'street')],
        5
      )

      expect(merged).toHaveLength(1)
      expect(merged[0].source).toBe('census')
    }
  })

  it('keeps single-letter street names distinct and non-empty', () => {
    const avenueE = mergeGeocodeResults(
      censusRow('1400 N AVENUE A, PORTALES, NM, 88130'),
      [photonRow('Avenue E, Portales, New Mexico', 'street')],
      5
    )
    const avenueA = mergeGeocodeResults(
      censusRow('1400 N AVENUE A, PORTALES, NM, 88130'),
      [photonRow('Avenue A, Portales, New Mexico', 'street')],
      5
    )

    expect(avenueE).toHaveLength(2)
    expect(avenueA).toHaveLength(1)
  })

  it('keeps a house row even when the street matches', () => {
    const merged = mergeGeocodeResults(
      censusRow('3308 N FOWLER ST, HOBBS, NM, 88240'),
      [photonRow('3308 N Fowler St, Hobbs, New Mexico', 'address')],
      5
    )

    expect(merged).toHaveLength(2)
  })

  it('keeps a street row whose name differs, and keeps both when unsure', () => {
    const different = mergeGeocodeResults(
      censusRow('1400 N AVENUE A, PORTALES, NM, 88130'),
      [photonRow('South Avenue E, Portales, New Mexico', 'street')],
      5
    )
    const unsure = mergeGeocodeResults(
      censusRow('3308, HOBBS, NM, 88240'),
      [photonRow('Main Street, Hobbs, New Mexico', 'street')],
      5
    )

    expect(different).toHaveLength(2)
    expect(unsure).toHaveLength(2)
  })

  it('keeps a street row that names a different city', () => {
    const merged = mergeGeocodeResults(
      censusRow('1400 N AVENUE A, PORTALES, NM, 88130'),
      [photonRow('N Avenue A, Hobbs, New Mexico', 'street')],
      5
    )

    expect(merged.map((row) => row.source)).toEqual(['census', 'photon'])
  })

  it('keeps a same-named street in another state', () => {
    const merged = mergeGeocodeResults(
      censusRow('100 MAIN ST, LAS VEGAS, NM, 87701'),
      [photonRow('Main Street, Las Vegas, Nevada', 'street')],
      5
    )

    expect(merged.map((row) => row.source)).toEqual(['census', 'photon'])
  })

  it('keeps both when the Photon label names no state', () => {
    const merged = mergeGeocodeResults(
      censusRow('1400 N AVENUE A, PORTALES, NM, 88130'),
      [photonRow('N Avenue A, Portales', 'street')],
      5
    )

    expect(merged).toHaveLength(2)
  })

  it('keeps both when the Photon label names no city', () => {
    const merged = mergeGeocodeResults(
      censusRow('3308 N FOWLER ST, HOBBS, NM, 88240'),
      [photonRow('N Fowler Street, Lea County, New Mexico', 'street')],
      5
    )

    expect(merged).toHaveLength(2)
  })

  it('still slices to the limit after prepending', () => {
    const photon = Array.from({ length: 5 }, (_, index) =>
      photonRow(`Place ${index}`, 'address')
    )

    expect(mergeGeocodeResults(censusRow('X, NM'), photon, 3)).toHaveLength(3)
  })
})

// --------------------------------------------------------------- searchPlaces
describe('searchPlaces', () => {
  beforeEach(() => {
    axiosGet.mockReset()
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    axiosGet.mockResolvedValue({ data: { features: [] } })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('puts the Census match first for a digit-leading query', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        match: {
          label: '3308 N FOWLER ST, HOBBS, NM, 88240',
          center: [-103.134427, 32.749044],
          source: 'census',
          precision: 'interpolated',
        },
      }),
    })

    const results = await searchPlaces('3308 N Fowler St, Hobbs, NM')

    expect(results[0]).toMatchObject({
      label: '3308 N FOWLER ST, HOBBS, NM, 88240',
      source: 'census',
      precision: 'interpolated',
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0][0])).toContain('geocode/address')
  })

  it('never calls Census for a ZIP or a place name', async () => {
    await searchPlaces('87801')
    await searchPlaces('Socorro')

    expect(fetchMock).not.toHaveBeenCalled()
    expect(axiosGet).toHaveBeenCalledTimes(2)
  })

  it('returns Photon rows when Census fails', async () => {
    axiosGet.mockResolvedValue({
      data: {
        features: [
          feature({
            osm_type: 'N',
            osm_id: 1,
            housenumber: '3308',
            street: 'Fowler St',
            city: 'Hobbs',
            type: 'house',
          }),
        ],
      },
    })
    fetchMock.mockRejectedValue(new Error('Census down'))

    const results = await searchPlaces('3308 N Fowler St, Hobbs, NM')

    expect(results).toHaveLength(1)
    expect(results[0].source).toBe('photon')
  })

  it('does not ask Census when the signal is already aborted', async () => {
    const controller = new AbortController()
    controller.abort()

    const results = await searchPlaces('3308 N Fowler St, Hobbs, NM', {
      signal: controller.signal,
    })

    expect(fetchMock).not.toHaveBeenCalled()
    expect(results).toEqual([])
  })

  it('throws only when both sources fail', async () => {
    axiosGet.mockRejectedValue(new Error('Photon down'))
    fetchMock.mockRejectedValue(new Error('Census down'))

    await expect(searchPlaces('3308 N Fowler St, Hobbs, NM')).rejects.toThrow(
      'Photon down'
    )
  })

  it('gives Census 1.5s and then renders Photon alone', async () => {
    vi.useFakeTimers()
    try {
      fetchMock.mockImplementation(
        (_url: unknown, init?: RequestInit) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () =>
              reject(new DOMException('Aborted', 'AbortError'))
            )
          })
      )

      const pending = searchPlaces('3308 N Fowler St, Hobbs, NM')
      await vi.advanceTimersByTimeAsync(1600)

      await expect(pending).resolves.toEqual([])
    } finally {
      vi.useRealTimers()
    }
  })
})

// ------------------------------------------------------------------ sample
describe('the 100-row New Mexico sample', () => {
  type SampleRow = {
    address: string
    census_label: string | null
    census_lat: number | null
    census_lon: number | null
    photon_strict_hit: boolean
    photon_street_label: string | null
  }

  const rows: SampleRow[] = JSON.parse(
    readFileSync(
      new URL('../fixtures/nm-address-sample-100.json', import.meta.url),
      'utf8'
    )
  )

  it('still holds 100 rows, 80 Census matches and 73 Photon misses', () => {
    expect(rows).toHaveLength(100)
    expect(rows.filter((row) => row.census_label)).toHaveLength(80)
    expect(
      rows.filter((row) => row.census_label && !row.photon_strict_hit)
    ).toHaveLength(73)
  })

  it('gives every Photon miss a labelled Census address row', () => {
    let resolved = 0

    for (const row of rows) {
      if (!row.census_label || row.photon_strict_hit) continue

      const census = normalizeCensusMatch({
        match: {
          label: row.census_label,
          center: [row.census_lon, row.census_lat],
        },
      })
      const photon: GeocodeResult[] = row.photon_street_label
        ? [photonRow(row.photon_street_label, 'street')]
        : []

      const merged = mergeGeocodeResults(census, photon, 5)
      const first = merged[0]

      expect(first?.source).toBe('census')
      expect(first?.label.trim()).not.toBe('')
      expect(first?.precision).toBe('interpolated')
      resolved += 1
    }

    expect(resolved).toBeGreaterThanOrEqual(73)
  })
})
