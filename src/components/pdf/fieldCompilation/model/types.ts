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

/**
 * One installed device as the sheet prints it (mockup pass 12 `.eq .it`):
 * a name slot plus label/value pairs. `facts` are line 1 (Model · Serial No ·
 * Cable Length · Rec Interval · Installed), `settings` line 2 (the acoustic
 * nma_WI_* contract); only pairs with a value are present — missing means
 * absent, never a dash. `notes` ride the settings line when there is one,
 * otherwise the end of line 1, and are '' when absent.
 */
export type EquipmentItem = {
  name: string
  facts: Array<[string, string]>
  settings: Array<[string, string]>
  notes: string
}

export type FieldSheetInput = Parameters<typeof buildFieldSheetModel>[0]
export type FieldSheetModel = ReturnType<typeof buildFieldSheetModel>
