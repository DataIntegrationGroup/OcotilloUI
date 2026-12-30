import { describe, expect, it } from 'vitest'
import { buildFieldSheetHtmlDocument } from '@/components/pdf/fieldCompilation/html/buildFieldSheetHtmlDocument'
import type { IContact, IWell } from '@/interfaces/ocotillo'

// Mockup parity (field-notes-mockup.html): each contact card has one Phone
// line; the primary card adds an optional Mobile row, the secondary card does
// not. A secondary contact whose only number is a mobile shows it in Phone.

const makeWell = (): IWell =>
  ({
    id: 1,
    name: 'WL-0001',
    thing_type: 'water-well',
    location_id: 1,
    created_at: '2026-01-01T00:00:00Z',
    release_status: 'public',
    current_location: { properties: { notes: [] } },
    site_notes: [],
    notes: [],
    measuring_notes: [],
    measuring_point_description: 'Top of casing',
  }) as unknown as IWell

const phone = (id: number, phone_number: string, phone_type: string) => ({
  id,
  phone_number,
  phone_type,
  created_at: new Date('2026-01-01T00:00:00Z'),
  release_status: 'public',
})

const contact = (
  contact_type: string,
  name: string,
  phones: ReturnType<typeof phone>[]
): IContact =>
  ({
    id: 1,
    name,
    contact_type,
    role: 'Owner',
    created_at: new Date('2026-01-01T00:00:00Z'),
    release_status: 'public',
    phones,
  }) as unknown as IContact

const htmlFor = (contacts: IContact[]): string =>
  buildFieldSheetHtmlDocument({
    well: makeWell(),
    contacts,
    assets: [],
    observations: [],
    sensorDeployments: [],
    sampleMethodsBySampleId: {},
    includeConfidentialContacts: false,
    standalone: true,
    includeOwnerPage: false,
    printedAt: new Date('2026-12-01T12:00:00Z'),
  })

const cardOf = (html: string, heading: string): string => {
  const start = html.indexOf(`<h2>${heading}</h2>`)
  if (start < 0) return ''
  return html.slice(start, html.indexOf('</div>', start))
}

describe('contact card Phone slot (mockup parity)', () => {
  it('prints a mobile-only secondary number in the secondary Phone slot', () => {
    const html = htmlFor([
      contact('primary', 'Dolores Baca', [phone(1, '5755550123', 'Primary')]),
      contact('secondary', 'Ramon Baca', [phone(2, '5755550148', 'Mobile')]),
    ])
    const secondary = cardOf(html, 'Secondary Contact')
    expect(secondary).toContain('<strong>Phone</strong> (575) 555-0148')
    expect(secondary).not.toContain('Mobile')
  })

  it('keeps a non-mobile secondary number ahead of the mobile', () => {
    const html = htmlFor([
      contact('primary', 'Dolores Baca', [phone(1, '5755550123', 'Primary')]),
      contact('secondary', 'Ramon Baca', [
        phone(2, '5755550111', 'Work'),
        phone(3, '5755550148', 'Mobile'),
      ]),
    ])
    const secondary = cardOf(html, 'Secondary Contact')
    expect(secondary).toContain('<strong>Phone</strong> (575) 555-0111')
    expect(secondary).not.toContain('555-0148')
  })

  it('leaves the primary Phone slot to a landline and its Mobile row separate', () => {
    const html = htmlFor([
      contact('primary', 'Dolores Baca', [phone(1, '5755550187', 'Mobile')]),
      contact('secondary', 'Ramon Baca', []),
    ])
    const primary = cardOf(html, 'Primary Contact')
    expect(primary).toContain('<strong>Phone</strong> </p>')
    expect(primary).toContain('<strong>Mobile</strong> (575) 555-0187')
    const secondary = cardOf(html, 'Secondary Contact')
    expect(secondary).toContain('<strong>Phone</strong> </p>')
  })
})
