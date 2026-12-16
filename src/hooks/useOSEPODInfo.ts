import { useQuery } from '@tanstack/react-query'
import posthog from 'posthog-js'
import { settings } from '@/settings'
import type { OSEPODAttributes } from '@/utils/osePodSummary'

// The layer URL comes from config (an https ArcGIS endpoint), so it is typed
// as one for ExternalLink.
export const osePodQueryUrl = (): `https://${string}` =>
  `${settings.ose_pod_feature_layer_url.replace(/\/+$/, '')}/query` as `https://${string}`

// Logs a failed POD lookup with the service URL, and reports it to PostHog, so
// an upstream outage or rename (BDMS-1679) is visible instead of only showing
// up as the card's generic error state.
const reportPODFailure = (pod_id: string, url: string, error: Error) => {
  console.error(
    `OSE POD lookup failed for ${pod_id} (${url}): ${error.message}`
  )
  posthog.captureException(error, {
    component: 'OSEPODInfoCard',
    pod_id,
    service_url: url,
  })
}

// Queries the OSE Points of Diversion feature service for one POD's attributes.
export const fetchPOD = async (
  pod_id: string
): Promise<OSEPODAttributes | null> => {
  const url = new URL(osePodQueryUrl())
  url.search = new URLSearchParams({
    // Single quotes are doubled so they cannot break out of the where clause.
    where: `db_file='${pod_id.replace(/'/g, "''")}'`,
    f: 'pjson',
    outFields: '*',
    outSR: '4326',
  }).toString()

  try {
    const res = await fetch(url)
    if (!res.ok) {
      throw new Error(`OSE POD request failed with status ${res.status}`)
    }

    const data = await res.json()
    // ArcGIS reports query failures in the body with a 200 status, so check explicitly.
    if (data?.error) {
      throw new Error(
        `OSE POD service error: ${data.error.message ?? 'unknown error'}`
      )
    }

    return (data?.features?.[0]?.attributes as OSEPODAttributes) ?? null
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error))
    reportPODFailure(pod_id, url.origin + url.pathname, err)
    throw err
  }
}

// React Query hook used by OSEPODInfoCard; skips fetch when pod_id is missing or "N/A".
export const useOSEPODInfo = (pod_id: string) => {
  const normalizedPodId = pod_id?.trim()
  const hasValidPodId = Boolean(normalizedPodId) && normalizedPodId !== 'N/A'

  return useQuery({
    queryKey: ['osepod', normalizedPodId],
    queryFn: () => fetchPOD(normalizedPodId),
    enabled: hasValidPodId,
    staleTime: 5 * 60 * 1000, // matches the other well-show queries
    gcTime: 10 * 60 * 1000,
  })
}
