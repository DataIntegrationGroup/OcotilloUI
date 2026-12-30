import { useMemo } from 'react'
import type { IContact } from '@/interfaces/ocotillo'
import { pickPrimaryAndSecondaryContact } from '@/components/pdf/fieldCompilation/model/contacts'

export { pickPrimaryAndSecondaryContact } from '@/components/pdf/fieldCompilation/model/contacts'

export const usePrimaryAndSecondaryContact = (contacts: IContact[]) => {
  return useMemo(() => pickPrimaryAndSecondaryContact(contacts), [contacts])
}
