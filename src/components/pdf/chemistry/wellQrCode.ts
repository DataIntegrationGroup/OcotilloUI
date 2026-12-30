import QRCode from 'qrcode'
import { buildWeaverLocationUrl } from '@/utils/wellPublicUrls'

const encodeQrDataUrl = async (url: string): Promise<string | null> => {
  try {
    return await QRCode.toDataURL(url, {
      errorCorrectionLevel: 'M',
      margin: 0,
      scale: 8,
      color: { dark: '#000000ff', light: '#ffffffff' },
    })
  } catch {
    return null
  }
}

export const buildWeaverQrDataUrl = async (
  pointId: string | null | undefined
): Promise<string | null> => {
  const url = buildWeaverLocationUrl(pointId)
  if (!url) return null
  return encodeQrDataUrl(url)
}

const isCoord = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

export const buildGoogleMapsUrl = (
  lat: number | null | undefined,
  lon: number | null | undefined
): string | null =>
  isCoord(lat) && isCoord(lon)
    ? `https://www.google.com/maps?q=${lat.toFixed(5)},${lon.toFixed(5)}`
    : null

export const buildGoogleMapsQrDataUrl = async (
  lat: number | null | undefined,
  lon: number | null | undefined
): Promise<string | null> => {
  const url = buildGoogleMapsUrl(lat, lon)
  if (!url) return null
  return encodeQrDataUrl(url)
}

type WellWithPoint = {
  current_location?: { geometry?: { coordinates?: unknown } | null } | null
}

export const buildWellMapsQrDataUrl = (
  well: WellWithPoint | null | undefined
): Promise<string | null> => {
  const coords = well?.current_location?.geometry?.coordinates
  const [lon, lat] = Array.isArray(coords) ? (coords as unknown[]) : []
  return buildGoogleMapsQrDataUrl(lat as number, lon as number)
}
