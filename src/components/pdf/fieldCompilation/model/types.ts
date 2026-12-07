/**
 * The field sheet's model contract: what the builder reads (FieldSheetInput)
 * and what both pages print from (FieldSheetModel). Types only.
 */
import type { IContact, IObservation } from '@/interfaces/ocotillo'
import type { buildFieldSheetModel } from './buildFieldSheetModel'

/** Fields the compilation adapter adds to an observation row (well-show path). */
export type SheetObservation = Partial<IObservation> & {
  water_level_method?: string | null
  water_level_measuring_staff?: string | null
  water_level_staff_contact?: IContact
  unit?: string | null
}

export type AssetLike = {
  id?: number | string
  name?: string | null
  label?: string | null
  signed_url?: string | null
  mime_type?: string | null
}
export type Row = Record<string, string>

export type FieldSheetInput = Parameters<typeof buildFieldSheetModel>[0]
export type FieldSheetModel = ReturnType<typeof buildFieldSheetModel>
