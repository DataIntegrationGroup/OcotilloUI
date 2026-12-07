/**
 * Shared value formatting for both sheet pages (field sheet and owner
 * leave-behind). Pure; no react-pdf.
 */
import type { IContact, IWell } from '@/interfaces/ocotillo'
import { formatPhone } from '@/utils/FormatPhone'

export const isNum = (v: unknown): v is number => typeof v === 'number' && !Number.isNaN(v)

export const fixed = (v: unknown, digits = 2): string => (isNum(v) ? v.toFixed(digits) : '')

/**
 * Unit as printed: the source record's `*_unit` / `unit`, normalized
 * (`ftbgs` is still feet), falling back to 'ft' when the record has none.
 */
export const unitOf = (unit: string | null | undefined): string => {
  const u = (unit ?? '').trim()
  if (!u) return 'ft'
  if (/^(ft|feet|foot|ftbgs)$/i.test(u)) return 'ft'
  if (/^(m|meters?|metres?)$/i.test(u)) return 'm'
  return u
}

/** Team / data-research address on page 2 — a fixed literal, never looked up. */
export const FCN_TEAM_EMAIL = 'ocotillo-nmbg@nmt.edu'

export const text = (v: unknown): string => {
  if (v == null) return ''
  const str = String(v).trim()
  return str === '-' ? '' : str
}

export const siteNameOf = (well: IWell): string =>
  text(
    well.alternate_ids?.find(
      (alt) =>
        alt.relation?.toLowerCase() === 'same_as' &&
        alt.alternate_organization?.toLowerCase() === 'nmbgmr'
    )?.alternate_id ?? well.alternate_ids?.[0]?.alternate_id
  )

// Same pick as well-show.tsx (NMOSE + OSEPOD); any NMOSE id is the fallback.
export const oseOf = (well: IWell): string => {
  const ose = (well.alternate_ids ?? []).filter((alt) => alt?.alternate_organization === 'NMOSE')
  return text((ose.find((alt) => alt.relation === 'OSEPOD') ?? ose[0])?.alternate_id)
}

const isMobile = (type?: string | null) => /mobile|cell/i.test(type ?? '')

export const phoneOf = (contact?: IContact): string => {
  const p = contact?.phones?.find((ph) => ph?.phone_number?.trim() && !isMobile(ph.phone_type))
  return p ? formatPhone(p.phone_number.trim()) : ''
}

export const mobileOf = (contact?: IContact): string => {
  const p = contact?.phones?.find((ph) => ph?.phone_number?.trim() && isMobile(ph.phone_type))
  return p ? formatPhone(p.phone_number.trim()) : ''
}

export const emailOf = (contact?: IContact): string => text(contact?.emails?.[0]?.email)
