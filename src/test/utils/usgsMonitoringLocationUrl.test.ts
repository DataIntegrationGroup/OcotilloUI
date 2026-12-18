import { describe, expect, it } from 'vitest'
import { usgsMonitoringLocationUrl } from '@/utils/usgsMonitoringLocationUrl'

describe('usgsMonitoringLocationUrl', () => {
  it('links a bare site number to its monitoring location page', () => {
    expect(usgsMonitoringLocationUrl('08330000')).toBe(
      'https://waterdata.usgs.gov/monitoring-location/USGS-08330000/'
    )
  })

  it('does not double the USGS- prefix', () => {
    expect(usgsMonitoringLocationUrl('USGS-08330000')).toBe(
      'https://waterdata.usgs.gov/monitoring-location/USGS-08330000/'
    )
  })

  it('trims whitespace and encodes the id', () => {
    expect(usgsMonitoringLocationUrl(' 351234106123401 ')).toBe(
      'https://waterdata.usgs.gov/monitoring-location/USGS-351234106123401/'
    )
    expect(usgsMonitoringLocationUrl('a b')).toBe(
      'https://waterdata.usgs.gov/monitoring-location/USGS-a%20b/'
    )
  })

  it('never links to the retired NWISWeb pages', () => {
    expect(usgsMonitoringLocationUrl('08330000')).not.toContain('/nwis/')
  })
})
