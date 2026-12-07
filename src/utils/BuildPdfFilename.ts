import { IThing } from '@/interfaces/ocotillo/IThing'
import { localDateStamp } from './WellBatchExport'

/**
 * `NAME_YYYY-MM-DD_<uuid8>.pdf`. The date is the user's local day (ruling E,
 * as the batch filename), so it matches the sheet's "Printed" date; the uuid
 * keeps repeat downloads on the same day apart.
 */
export const buildPdfFilename = <T extends IThing | undefined>(
  thing: T,
  date: Date = new Date()
) => {
  const nano_uuid = crypto.randomUUID().replace(/-/g, '').slice(0, 8)

  const raw = thing?.name?.trim() || String(thing?.id ?? 'REPORT')
  const name = raw.toUpperCase().replace(/\s+/g, '_')

  return `${name}_${localDateStamp(date)}_${nano_uuid}.pdf`
}
