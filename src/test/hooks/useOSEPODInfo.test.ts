import posthog from 'posthog-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchPOD, osePodQueryUrl } from '@/hooks/useOSEPODInfo'

vi.mock('posthog-js', () => ({
  default: { captureException: vi.fn() },
}))

const jsonResponse = (body: unknown, status = 200) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as Response

describe('fetchPOD', () => {
  const fetchMock = vi.fn()
  let consoleError: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    fetchMock.mockReset()
    vi.mocked(posthog.captureException).mockReset()
    vi.stubGlobal('fetch', fetchMock)
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    consoleError.mockRestore()
  })

  it('queries the current OSE Points_of_Diversion layer', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ features: [{ attributes: { db_file: 'RG-94894' } }] })
    )

    const result = await fetchPOD('RG-94894')

    expect(result).toEqual({ db_file: 'RG-94894' })
    const requested = new URL(String(fetchMock.mock.calls[0][0]))
    expect(requested.pathname).toBe(
      '/qXZbWTdPDbTjl7Dy/arcgis/rest/services/Points_of_Diversion/FeatureServer/0/query'
    )
    expect(requested.searchParams.get('where')).toBe("db_file='RG-94894'")
    expect(osePodQueryUrl()).not.toContain('OSE_Points_of_Diversion')
  })

  it('treats an ArcGIS error body on HTTP 200 as a failure and reports it', async () => {
    // What OSE's retired OSE_Points_of_Diversion service answers (BDMS-1679).
    fetchMock.mockResolvedValue(
      jsonResponse({
        error: { code: 400, message: 'Invalid URL', details: ['Invalid URL'] },
      })
    )

    await expect(fetchPOD('SJ-03683')).rejects.toThrow('Invalid URL')

    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining('SJ-03683')
    )
    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining('/FeatureServer/0/query')
    )
    expect(posthog.captureException).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ pod_id: 'SJ-03683' })
    )
  })

  it('reports a non-2xx response', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 503))

    await expect(fetchPOD('RG-94894')).rejects.toThrow('status 503')
    expect(posthog.captureException).toHaveBeenCalledTimes(1)
  })

  it('returns null without reporting when the POD is not found', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ features: [] }))

    await expect(fetchPOD('RG-00000')).resolves.toBeNull()
    expect(posthog.captureException).not.toHaveBeenCalled()
    expect(consoleError).not.toHaveBeenCalled()
  })
})
