import type { IContact } from '@/interfaces/ocotillo'

export const pickPrimaryAndSecondaryContact = (
  contacts: IContact[]
): { primaryContact: IContact | undefined; secondaryContact: IContact | undefined } => {
  if (!contacts?.length) {
    return {
      primaryContact: undefined,
      secondaryContact: undefined,
    }
  }

  const normalized = contacts.map((contact) => ({
    ...contact,
    _normalizedType: (contact.contact_type ?? '').toLowerCase().trim(),
  }))

  let primary = normalized.find((c) => c._normalizedType === 'primary')

  if (!primary) {
    primary = normalized.find((c) => c._normalizedType === 'owner')
  }

  if (!primary) {
    primary = normalized[0]
  }

  let secondary: IContact | undefined = undefined

  if (normalized.length > 1) {
    secondary =
      normalized.find((c) => c._normalizedType === 'secondary') ??
      normalized.find((c) => c !== primary)
  }

  return {
    primaryContact: primary,
    secondaryContact: secondary,
  }
}
