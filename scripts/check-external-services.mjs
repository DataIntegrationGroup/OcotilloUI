#!/usr/bin/env node
// Checks that the third-party services OcotilloUI calls from the browser still
// answer the way the UI expects. Run it before a release (runbook 2.x and 3.x)
// and after one (8.x):
//
//   node scripts/check-external-services.mjs          # human-readable table
//   node scripts/check-external-services.mjs --json   # machine-readable
//
// Exits 1 if any check marked `critical` fails. A non-critical failure (an
// outbound link, or a keyed API we can only reach) is printed as WARN.
//
// CD_staging.yml and CD_production.yml run it as a release gate: a critical
// failure stops the deploy. Mark a check critical only if the UI is broken
// without that service, because a critical flake blocks a release.
//
// Why this exists: BDMS-1679. OSE renamed its ArcGIS service, ArcGIS answered
// HTTP 200 with an `error` body, the OSE POD card broke, and no smoke test,
// Cypress run, or click-through noticed, because none of them call anything
// outside our own API. Keep this list in step with the URLs in src/ -- when you
// add a new external fetch, add a check here.
//
// Needs Node 18+ (global fetch). No dependencies.

const TIMEOUT_MS = 20000

// Known-good identifiers. Public records; change them if one is ever retired.
const OSE_POD_IDS = ['RG-94894', 'SJ-03683'] // WL-0001, AR-0102
const USGS_SITE_NO = '08330000' // Rio Grande at Albuquerque
const POINT = { x: -106.9, y: 34.06 } // Socorro

// Same default as settings.ose_pod_feature_layer_url (src/settings.tsx); set
// VITE_OSE_POD_FEATURE_LAYER_URL to check an override.
const OSE_POD_LAYER = (
  process.env.VITE_OSE_POD_FEATURE_LAYER_URL ||
  'https://services2.arcgis.com/qXZbWTdPDbTjl7Dy/arcgis/rest/services/Points_of_Diversion/FeatureServer/0'
).replace(/\/+$/, '')
const NATIONAL_MAP = 'https://basemap.nationalmap.gov/arcgis/rest/services'
const OPENFREEMAP = 'https://tiles.openfreemap.org'

const osePodQuery = (podId) => {
  const u = new URL(`${OSE_POD_LAYER}/query`)
  u.search = new URLSearchParams({
    where: `db_file='${podId}'`,
    f: 'pjson',
    outFields: '*',
    outSR: '4326',
  }).toString()
  return u.toString()
}

// expect: 'json' parses the body and runs `validate`; 'image' and 'any' only
// check the status and content type.
const CHECKS = [
  ...OSE_POD_IDS.map((id) => ({
    name: `OSE POD query (${id})`,
    source: 'src/hooks/useOSEPODInfo.ts (card + alternate IDs link)',
    critical: true,
    url: osePodQuery(id),
    expect: 'json',
    validate: (d) =>
      d?.features?.length > 0 ? null : 'no features returned for a known POD',
  })),
  {
    name: 'OSE water right summary link',
    source: 'src/pages/ocotillo/thing-id-link/list.tsx',
    critical: false,
    url: 'https://nmwrrs.ose.nm.gov/ReportDispatcher?type=WRHTML&name=WaterRightSummaryHTML.jrxml&basin=RG&nbr=94894&suffix=',
    expect: 'any',
  },
  {
    name: 'USGS monitoring location (USGS card)',
    source: 'src/hooks/useUSGSSiteInfo.ts',
    critical: true,
    url: `https://api.waterdata.usgs.gov/ogcapi/v0/collections/monitoring-locations/items?f=json&limit=1&monitoring_location_number=${USGS_SITE_NO}`,
    expect: 'json',
    validate: (d) =>
      d?.features?.length > 0 ? null : 'no feature for a known site number',
  },
  {
    name: 'USGS monitoring location queryables',
    source: 'src/hooks/useUSGSSiteInfo.ts',
    critical: true,
    url: 'https://api.waterdata.usgs.gov/ogcapi/v0/collections/monitoring-locations/queryables?f=json',
    expect: 'json',
    validate: (d) => (d?.properties ? null : 'no properties in queryables'),
  },
  {
    // NWISWeb (/nwis/uv) is being retired; links go to the Monitoring
    // Location Page instead (src/utils/usgsMonitoringLocationUrl.ts).
    name: 'USGS monitoring location page link',
    source: 'src/pages/ocotillo/thing-id-link/list.tsx',
    critical: false,
    url: `https://waterdata.usgs.gov/monitoring-location/USGS-${USGS_SITE_NO}/`,
    expect: 'any',
  },
  {
    name: 'USGS elevation point query',
    source: 'src/hooks/useElevation.ts',
    critical: true,
    url: `https://epqs.nationalmap.gov/v1/json?x=${POINT.x}&y=${POINT.y}&units=Feet&wkid=4326&includeDate=False`,
    expect: 'json',
    validate: (d) =>
      Number.isFinite(Number(d?.value)) ? null : `no numeric elevation (value=${d?.value})`,
  },
  // USGSImageryTopo was retired after 2026-11-16 (BDMS-1680); "Satellite +
  // Labels" is now USGSImageryOnly with OpenFreeMap labels on top.
  ...['USGSImageryOnly', 'USGSTopo', 'USGSShadedReliefOnly'].map(
    (svc) => ({
      name: `National Map basemap tile (${svc})`,
      source: 'src/basemaps.ts',
      critical: true,
      url: `${NATIONAL_MAP}/${svc}/MapServer/tile/6/25/13`,
      expect: 'image',
    })
  ),
  ...['positron', 'dark', 'bright', 'liberty'].map((style) => ({
    name: `OpenFreeMap style (${style})`,
    source: 'src/basemaps.ts',
    critical: true,
    url: `${OPENFREEMAP}/styles/${style}`,
    expect: 'json',
    validate: (d) => (Array.isArray(d?.layers) ? null : 'style has no layers'),
  })),
  {
    name: 'OpenFreeMap vector tiles (Satellite + Labels)',
    source: 'src/basemaps.ts (OPENFREEMAP_VECTOR_URL)',
    critical: true,
    url: `${OPENFREEMAP}/planet`,
    expect: 'json',
    validate: (d) =>
      Array.isArray(d?.tiles) && d.tiles.length > 0
        ? null
        : 'TileJSON has no tiles',
  },
  {
    name: 'OpenFreeMap glyphs (Noto Sans Regular)',
    source: 'src/basemaps.ts',
    critical: true,
    url: `${OPENFREEMAP}/fonts/Noto%20Sans%20Regular/0-255.pbf`,
    expect: 'any',
  },
  {
    name: 'ST2 FROST server',
    source: 'src/settings.tsx (st2_url)',
    critical: true,
    url: 'https://st2.newmexicowaterdata.org/FROST-Server/v1.1',
    expect: 'json',
    validate: (d) => (Array.isArray(d?.value) ? null : 'no `value` array'),
  },
  {
    name: 'Wellntel analytics API (reachability only, keyed)',
    source: 'src/settings.tsx (wellntel.api_url)',
    critical: false,
    url: 'https://connect.wellntel.com/analytics-api',
    expect: 'reachable',
  },
]

async function runCheck(check) {
  const started = Date.now()
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(check.url, { signal: ctrl.signal, redirect: 'follow' })
    const ms = Date.now() - started
    const type = res.headers.get('content-type') || ''

    if (check.expect === 'reachable') {
      // A keyed API may answer 401/403/404 without a key; only 5xx or no
      // answer counts as down.
      return res.status < 500
        ? { ok: true, status: res.status, ms }
        : { ok: false, status: res.status, ms, reason: `HTTP ${res.status}` }
    }
    if (!res.ok) {
      return { ok: false, status: res.status, ms, reason: `HTTP ${res.status}` }
    }
    if (check.expect === 'image') {
      return type.startsWith('image/')
        ? { ok: true, status: res.status, ms }
        : { ok: false, status: res.status, ms, reason: `content-type ${type || 'missing'}, not an image` }
    }
    if (check.expect === 'json') {
      const text = await res.text()
      let data
      try {
        data = JSON.parse(text)
      } catch {
        return { ok: false, status: res.status, ms, reason: 'body is not JSON' }
      }
      // ArcGIS (and some others) report failures as HTTP 200 + {"error": ...}.
      if (data && typeof data === 'object' && data.error) {
        const msg = data.error.message || JSON.stringify(data.error)
        return { ok: false, status: res.status, ms, reason: `error body: ${msg}` }
      }
      const problem = check.validate ? check.validate(data) : null
      return problem
        ? { ok: false, status: res.status, ms, reason: problem }
        : { ok: true, status: res.status, ms }
    }
    return { ok: true, status: res.status, ms }
  } catch (err) {
    const reason = err.name === 'AbortError' ? `timeout after ${TIMEOUT_MS} ms` : String(err.cause?.code || err.message)
    return { ok: false, status: null, ms: Date.now() - started, reason }
  } finally {
    clearTimeout(timer)
  }
}

const results = await Promise.all(
  CHECKS.map(async (c) => ({ ...c, ...(await runCheck(c)) }))
)

const asJson = process.argv.includes('--json')
if (asJson) {
  console.log(
    JSON.stringify(
      results.map(({ name, source, critical, url, ok, status, ms, reason }) => ({
        name, source, critical, url, ok, status, ms, reason: reason ?? null,
      })),
      null,
      2
    )
  )
} else {
  for (const r of results) {
    const label = r.ok ? 'PASS' : r.critical ? 'FAIL' : 'WARN'
    const detail = r.ok ? `${r.status} in ${r.ms} ms` : r.reason
    console.log(`${label}  ${r.name}  -- ${detail}`)
    if (!r.ok) console.log(`      ${r.url}\n      used by ${r.source}`)
  }
}

const failed = results.filter((r) => !r.ok && r.critical).length
const warned = results.filter((r) => !r.ok && !r.critical).length
const passed = results.filter((r) => r.ok).length
if (!asJson) {
  console.log(`\n${passed} passed, ${failed} failed, ${warned} warnings`)
}
process.exit(failed > 0 ? 1 : 0)
