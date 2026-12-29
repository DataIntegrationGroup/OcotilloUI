import { describe, expect, it, vi } from 'vitest'
import {
  buildFieldSheetHtmlDocument,
  type FieldSheetHtmlArgs,
} from '@/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument'
import { inlineFieldSheetPhotos } from '@/components/pdf/fieldCompilation/html/fieldSheetPhotos'
import fixture from '@/test/fcn/fixtures/01-full-contacts.json'

const photoBytes = new TextEncoder().encode('photo-bytes')

const okResponse = () => ({
  ok: true,
  status: 200,
  blob: async () =>
    new Blob([photoBytes], { type: 'application/octet-stream' }),
})

const baseArgs = (assets: unknown[]): FieldSheetHtmlArgs =>
  ({
    well: fixture.well,
    contacts: [],
    assets,
    observations: [],
    sensorDeployments: [],
    sampleMethodsBySampleId: {},
    includeConfidentialContacts: false,
    standalone: true,
    includeOwnerPage: false,
  }) as unknown as FieldSheetHtmlArgs

describe('inlineFieldSheetPhotos', () => {
  it('inlines image assets into mime-typed data URLs and renders them', async () => {
    const fetchMock = vi.fn(async () => okResponse())
    vi.stubGlobal('fetch', fetchMock)
    const assets = [
      {
        id: 1,
        name: 'one.JPG',
        signed_url: 'https://storage/one',
        mime_type: 'image/png',
      },
      {
        id: 2,
        name: 'two.JPG',
        signed_url: 'https://storage/two',
        mime_type: 'image/png',
      },
    ]

    const inlined = await inlineFieldSheetPhotos(assets)

    expect(fetchMock).toHaveBeenCalledTimes(2)
    for (const asset of inlined) {
      expect(asset.data_url).toBe(
        `data:image/png;base64,${Buffer.from(photoBytes).toString('base64')}`
      )
    }

    const html = buildFieldSheetHtmlDocument(baseArgs(inlined))
    expect(html).toContain('src="data:image/png;base64,')
    expect(html).not.toContain('<img src="https://')
  })

  it('keeps a rejected asset out of the HTML while others still render', async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url === 'https://storage/bad' ? { ok: false, status: 500 } : okResponse()
    )
    vi.stubGlobal('fetch', fetchMock)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const assets = [
      {
        id: 1,
        name: 'bad.JPG',
        signed_url: 'https://storage/bad',
        mime_type: 'image/jpeg',
      },
      {
        id: 2,
        name: 'good.JPG',
        signed_url: 'https://storage/good',
        mime_type: 'image/png',
      },
    ]

    const inlined = await inlineFieldSheetPhotos(assets)

    expect(inlined[0].data_url).toBeNull()
    expect(inlined[1].data_url).toMatch(/^data:image\/png;base64,/)
    expect(warn).toHaveBeenCalled()

    const html = buildFieldSheetHtmlDocument(baseArgs(inlined))
    expect(html.match(/class="pf"><img/g)).toHaveLength(1)

    warn.mockRestore()
  })

  it('leaves fixture-path assets whose signed_url is already a data URL alone', async () => {
    const fetchMock = vi.fn(async () => okResponse())
    vi.stubGlobal('fetch', fetchMock)
    const asset = {
      id: 1,
      name: 'fixture.png',
      signed_url: 'data:image/png;base64,QUJD',
      mime_type: 'image/png',
    }

    const inlined = await inlineFieldSheetPhotos([asset])

    expect(fetchMock).not.toHaveBeenCalled()
    expect(inlined[0]).toEqual(asset)

    const html = buildFieldSheetHtmlDocument(baseArgs(inlined))
    expect(html).toContain('src="data:image/png;base64,QUJD"')
  })
})
