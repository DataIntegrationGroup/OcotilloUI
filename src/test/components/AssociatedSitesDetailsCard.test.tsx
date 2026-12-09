// @vitest-environment jsdom

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AssociatedSitesDetailsCard } from '@/components/ContactShow/AssociatedSitesDetailsCard'
import type { AssociatedSiteRow } from '@/hooks/useAssociatedSiteRows'

const navigate = vi.fn()

vi.mock('react-router', () => ({ useNavigate: () => navigate }))
vi.mock('@/components/ContactShow/AssociatedSitesMap', () => ({
  AssociatedSitesMap: () => null,
}))

describe('AssociatedSitesDetailsCard', () => {
  it('shows associated sites without report actions and retains site navigation', async () => {
    const row: AssociatedSiteRow = {
      id: 1,
      name: 'Well A',
      thingType: 'well',
      showPath: '/ocotillo/well/show/1',
      lastCheckedDate: null,
      lastCheckedBy: null,
      depthToWater: null,
      wellDepth: null,
      wellDepthUnit: null,
      holeDepth: null,
      holeDepthUnit: null,
      elevation: null,
      elevationUnit: 'ft',
      latitude: null,
      longitude: null,
      isLoading: false,
    }

    render(<AssociatedSitesDetailsCard rows={[row]} />)

    expect(screen.queryByRole('columnheader', { name: 'Report' })).toBeNull()
    expect(screen.queryByRole('button', { name: /owner|field/i })).toBeNull()
    await userEvent.setup().click(screen.getByText('Well A'))
    expect(navigate).toHaveBeenCalledWith('/ocotillo/well/show/1')
  })
})
