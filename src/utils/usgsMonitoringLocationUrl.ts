// USGS is retiring the legacy NWISWeb pages (waterdata.usgs.gov/nwis/...)
// through early 2027. A site's replacement is its Monitoring Location Page.
export const usgsMonitoringLocationUrl = (
  siteNo: string
): `https://${string}` => {
  const id = siteNo.trim().replace(/^USGS-/i, '')
  return `https://waterdata.usgs.gov/monitoring-location/USGS-${encodeURIComponent(id)}/`
}
