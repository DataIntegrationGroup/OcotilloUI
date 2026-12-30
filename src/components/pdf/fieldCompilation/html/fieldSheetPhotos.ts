const MAX_EDGE_PX = 900
const MAX_DATA_URL_BYTES = 350 * 1024
const JPEG_QUALITY = 0.85

export type FieldSheetPhotoSource = {
  signed_url?: string | null
  mime_type?: string | null
}

export type InlinedFieldSheetPhoto<T> = T & { data_url?: string | null }

const base64Of = (buffer: ArrayBuffer): string => {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

const isImageAsset = (asset: unknown): boolean => {
  const candidate = asset as FieldSheetPhotoSource
  return (
    typeof candidate.signed_url === 'string' &&
    candidate.signed_url !== '' &&
    !candidate.signed_url.startsWith('data:') &&
    typeof candidate.mime_type === 'string' &&
    candidate.mime_type.startsWith('image/')
  )
}

const encodeViaCanvas = async (
  blob: Blob,
  mimeType: string
): Promise<string | null> => {
  if (typeof createImageBitmap !== 'function') return null
  const bitmap = await createImageBitmap(blob)
  let scale = Math.min(1, MAX_EDGE_PX / Math.max(bitmap.width, bitmap.height))
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) return null
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const dataUrl = mimeType.startsWith('image/png')
      ? canvas.toDataURL('image/png')
      : canvas.toDataURL('image/jpeg', JPEG_QUALITY)
    if (dataUrl.length <= MAX_DATA_URL_BYTES || scale <= 0.2) return dataUrl
    scale *= 0.7
  }
  return null
}

const inlineOneAsset = async <T>(
  asset: T
): Promise<InlinedFieldSheetPhoto<T>> => {
  if (!isImageAsset(asset)) return asset as InlinedFieldSheetPhoto<T>
  const candidate = asset as FieldSheetPhotoSource
  const response = await fetch(candidate.signed_url as string, {
    credentials: 'omit',
  })
  if (!response.ok) {
    throw new Error(`Photo fetch failed with status ${response.status}`)
  }
  const blob = await response.blob()
  const canvasDataUrl = await encodeViaCanvas(blob, candidate.mime_type ?? '')
  const dataUrl =
    canvasDataUrl ??
    `data:${candidate.mime_type};base64,${base64Of(await blob.arrayBuffer())}`
  return { ...asset, data_url: dataUrl }
}

export const inlineFieldSheetPhotos = async <T>(
  assets: readonly T[]
): Promise<Array<InlinedFieldSheetPhoto<T>>> => {
  const results = await Promise.allSettled(
    assets.map((asset) => inlineOneAsset(asset))
  )
  return results.map((result, index) => {
    if (result.status === 'fulfilled') return result.value
    console.warn(
      `Field-sheet photo ${index + 1} failed to inline`,
      result.reason
    )
    return { ...assets[index], data_url: null }
  })
}
