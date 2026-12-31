// BDMS-1637 AC5: cached and uncached sample derivations must produce the same
// field-sheet output, not only the same method/contact maps.
import { describe, expect, it } from 'vitest'
import {
  buildFieldSheetHtmlDocument,
  type FieldSheetHtmlArgs,
} from '@/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument'
import {
  createSampleCache,
  fetchSampleMapsByIds,
  latestSampleIds,
} from '@/pages/ocotillo/thing/useSampleMaps'
import fixture from '@/test/fcn/fixtures/01-full-contacts.json'

const sampleIds = latestSampleIds(fixture.observations)

const providerFor = () => ({
  getOne: async ({ id }: { resource: string; id: number }) => ({
    data: {
      id,
      sample_method: id === 102 ? 'Electric tape' : 'Steel tape',
      contact: id === 102 ? null : { id: 9, name: 'Field Tech' },
    },
  }),
})

const htmlFor = (maps: Awaited<ReturnType<typeof fetchSampleMapsByIds>>) =>
  buildFieldSheetHtmlDocument({
    well: fixture.well,
    contacts: fixture.contacts,
    assets: fixture.assets,
    observations: fixture.observations,
    sensorDeployments: fixture.sensorDeployments,
    sampleMethodsBySampleId: maps.sampleMethodsBySampleId,
    sampleContactsBySampleId: maps.sampleContactsBySampleId,
    includeConfidentialContacts: false,
    standalone: fixture.options.standalone,
    includeOwnerPage: fixture.options.includeOwnerPage,
    fieldStaffContact: fixture.fieldStaffContact,
    yearSpan: fixture.yearSpan,
    printedAt: new Date(fixture.printedAt),
    chartSeries: [],
  } as unknown as FieldSheetHtmlArgs)

describe('BDMS-1637 AC5 cached vs uncached field-sheet output', () => {
  it('renders identical field-sheet HTML from a cached and an uncached derivation', async () => {
    expect(sampleIds).toEqual([102, 101])

    const uncached = await fetchSampleMapsByIds(providerFor(), sampleIds)
    const cachedProvider = providerFor()
    const cached = await fetchSampleMapsByIds(
      cachedProvider,
      sampleIds,
      createSampleCache(cachedProvider)
    )

    const uncachedHtml = htmlFor(uncached)
    expect(uncachedHtml).toContain('Electric tape')
    expect(uncachedHtml).toContain('Field Tech')
    expect(htmlFor(cached)).toBe(uncachedHtml)
  })
})
