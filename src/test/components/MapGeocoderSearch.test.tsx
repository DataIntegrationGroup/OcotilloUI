// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { MapGeocoderSearch } from '@/components/MapGeocoderSearch'
import type { GeocodeResult } from '@/utils/geocode'

const { searchPlacesMock } = vi.hoisted(() => ({ searchPlacesMock: vi.fn() }))

vi.mock('@/utils/geocode', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/geocode')>()
  return { ...actual, searchPlaces: searchPlacesMock }
})

const CENSUS_LABEL = '3308 N FOWLER ST, HOBBS, NM, 88240'

const censusRow: GeocodeResult = {
  id: 'census-1',
  label: CENSUS_LABEL,
  center: [-103.134427, 32.749044],
  source: 'census',
  precision: 'interpolated',
}

const houseRow: GeocodeResult = {
  id: 'photon-house',
  label: '3308 N Fowler Street, Hobbs, New Mexico',
  center: [-103.13, 32.75],
  source: 'photon',
  precision: 'address',
}

const streetRow: GeocodeResult = {
  id: 'photon-street',
  label: 'N Fowler Street, Hobbs, New Mexico',
  center: [-103.13, 32.75],
  source: 'photon',
  precision: 'street',
}

const cityRow: GeocodeResult = {
  id: 'photon-city',
  label: 'Socorro, New Mexico',
  center: [-106.9, 34.06],
  source: 'photon',
  precision: 'place',
}

const renderSearch = () => {
  const onSelect = vi.fn()
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )

  render(<MapGeocoderSearch onSelect={onSelect} />, { wrapper })
  return { onSelect }
}

const input = () => screen.getByRole('textbox', { name: /Search the map/i })

const typeQuery = async (query = '3308 N Fowler St, Hobbs, NM') => {
  const user = userEvent.setup()
  await user.click(input())
  await user.type(input(), query)
  await waitFor(() => expect(searchPlacesMock).toHaveBeenCalled())
  return user
}

beforeEach(() => {
  searchPlacesMock.mockReset()
})

describe('MapGeocoderSearch result labels', () => {
  it('labels the Census row approximate and credits it', async () => {
    searchPlacesMock.mockResolvedValue([censusRow, houseRow, streetRow])
    renderSearch()

    await typeQuery()

    expect(await screen.findByText(CENSUS_LABEL)).toBeInTheDocument()
    expect(screen.getByText('Approximate · Census')).toBeInTheDocument()
    expect(screen.getByText('Street')).toBeInTheDocument()
    expect(
      screen.getByText('Address matches: U.S. Census Bureau')
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Search by Photon · © OpenStreetMap contributors/)
    ).toBeInTheDocument()
  })

  it('says so when only a street was found, and keeps the list', async () => {
    searchPlacesMock.mockResolvedValue([streetRow])
    renderSearch()

    await typeQuery()

    expect(
      await screen.findByText('N Fowler Street, Hobbs, New Mexico')
    ).toBeInTheDocument()
    expect(await screen.findByText('Street match only.')).toBeInTheDocument()
    expect(
      screen.queryByText('Address matches: U.S. Census Bureau')
    ).not.toBeInTheDocument()
  })

  it('shows no Address or Street caption for a city row', async () => {
    searchPlacesMock.mockResolvedValue([cityRow])
    renderSearch()

    await typeQuery('Socorro')

    expect(
      await screen.findByText('Socorro, New Mexico')
    ).toBeInTheDocument()
    expect(screen.queryByText('Address')).not.toBeInTheDocument()
    expect(screen.queryByText('Street')).not.toBeInTheDocument()
  })

  it('shows the empty message when nothing matched', async () => {
    searchPlacesMock.mockResolvedValue([])
    renderSearch()

    await typeQuery()

    expect(await screen.findByText('No matches found.')).toBeInTheDocument()
  })

  it('shows the unavailable message when both sources fail', async () => {
    searchPlacesMock.mockRejectedValue(new Error('Photon down'))
    renderSearch()

    await typeQuery()

    expect(
      await screen.findByText('Search is unavailable right now.')
    ).toBeInTheDocument()
  })
})

describe('MapGeocoderSearch selection', () => {
  it('calls onSelect exactly once when a row is clicked', async () => {
    searchPlacesMock.mockResolvedValue([censusRow, houseRow])
    const { onSelect } = renderSearch()

    const user = await typeQuery()
    await user.click(await screen.findByText(CENSUS_LABEL))

    await waitFor(() => expect(onSelect).toHaveBeenCalledTimes(1))
    expect(onSelect.mock.calls[0][0]).toMatchObject({
      label: CENSUS_LABEL,
      source: 'census',
    })

    // The label now drives a fresh query; that must not re-select.
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(onSelect).toHaveBeenCalledTimes(1)
  })

  it('calls onSelect exactly once when Enter picks the first row', async () => {
    searchPlacesMock.mockResolvedValue([censusRow, houseRow])
    const { onSelect } = renderSearch()

    const user = await typeQuery()
    await screen.findByText(CENSUS_LABEL)
    await user.keyboard('{Enter}')

    await waitFor(() => expect(onSelect).toHaveBeenCalledTimes(1))
    expect(onSelect.mock.calls[0][0]).toMatchObject({ label: CENSUS_LABEL })

    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(onSelect).toHaveBeenCalledTimes(1)
  })
})
