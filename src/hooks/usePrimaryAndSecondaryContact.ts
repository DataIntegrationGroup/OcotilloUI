import { useMemo } from 'react'
import type { IContact } from '@/interfaces/ocotillo'
import { pickPrimaryAndSecondaryContact } from '@/components/pdf/fieldCompilation/model/contacts'

// Re-export keeps the historical hook-module API intact (hooks/index.ts star-exports it).
export { pickPrimaryAndSecondaryContact } from '@/components/pdf/fieldCompilation/model/contacts'

/** Memoized hook wrapper around pickPrimaryAndSecondaryContact. */
export const usePrimaryAndSecondaryContact = (contacts: IContact[]) => {
  return useMemo(() => pickPrimaryAndSecondaryContact(contacts), [contacts])
}
