/**
 * Data -> FieldSheetModel: the one place that interprets well data for the
 * field sheet. Pure; no react-pdf, no I/O. `printedAt` is injectable so
 * renders repeat (the harness fixes it).
 */
import type { BaseRecord } from '@refinedev/core'
import { pickPrimaryAndSecondaryContact } from '@/hooks/usePrimaryAndSecondaryContact'
import { levelStatusOf, yearSpanOf } from '@/hooks/useWellCompilationData'
import type { IContact, IObservation, IWell } from '@/interfaces/ocotillo'
import type { SensorDeploymentRow } from '@/utils'
import { sanitizeContacts } from '@/utils'
import {
  dtwBelowMp,
  emailOf,
  fixed,
  formatSheetDate,
  isNum,
  mobileOf,
  newestFirst,
  phoneOf,
  recIntervalHours,
  splitSiteNote,
  text,
  unitOf,
} from './format'
import type { AssetLike, Row, SheetObservation } from './types'

export const buildFieldSheetModel = ({
  well,
  contacts,
  assets,
  observations,
  sensorDeployments,
  sampleMethodsBySampleId,
  staffBySampleId,
  includeConfidentialContacts,
  yearSpan: historyYearSpan,
  printedAt = new Date(),
}: {
  well: IWell
  contacts: IContact[]
  assets: BaseRecord[]
  observations: readonly Partial<IObservation>[]
  sensorDeployments: SensorDeploymentRow[]
  sampleMethodsBySampleId: Record<number, string>
  staffBySampleId?: Record<string, string>
  includeConfidentialContacts: boolean
  /** Year span of the full observation history (adapter); else the rows'. */
  yearSpan?: string
  printedAt?: Date
}) => {
  const visible = sanitizeContacts(contacts, includeConfidentialContacts)
  const { primaryContact, secondaryContact } = pickPrimaryAndSecondaryContact(visible)
  // Water-level readings only: field events also carry chemistry samples,
  // whose observations have no depth and no level status. A dry reading
  // (status, no depth) stays and prints DTW blank.
  const ordered = newestFirst(observations).filter(isWaterLevelReading)

  const lastRows: Row[] = ordered.slice(0, 2).map((o) => {
    return {
      date: formatSheetDate(o.observation_datetime),
      dtw: fixed(dtwBelowMp(o)),
      // Sample lookup first (preview / batch); well-show rows already carry the
      // sample's method as `water_level_method` (well-show.tsx recentObservations).
      method: (o.sample_id != null ? text(sampleMethodsBySampleId[o.sample_id]) : '') || text((o as SheetObservation).water_level_method),
      status: levelStatusOf(o),
      staff: (o.sample_id != null ? text(staffBySampleId?.[String(o.sample_id)]) : '') || text((o as SheetObservation).water_level_measuring_staff),
      siteNotes: '', // Handled separately by Site Notes field
    }
  })

  const latest = ordered[0]
  // Observation unit for every printed depth (DTW, readings, caption).
  const depthUnit = unitOf((latest as { unit?: string | null } | undefined)?.unit)

  // Page-2 named staff: the staff shown for the latest measurement, matched by
  // name against the contacts already loaded for this well. No match -> no
  // email / mobile (blank, never guessed).
  // The sample's own contact (carried on the row by the adapter) is the person
  // behind Last Measurements · Staff; the well's contacts are the fallback.
  const latestStaff = lastRows[0]?.staff ?? ''
  const rowStaffContact = (latest as SheetObservation | undefined)?.water_level_staff_contact
  const staffContact = latestStaff
    ? (rowStaffContact && text(rowStaffContact.name) === latestStaff
        ? rowStaffContact
        : undefined) ?? visible.find((c) => text(c?.name) === latestStaff)
    : undefined
  const fieldStaff = {
    name: latestStaff,
    mobile: mobileOf(staffContact),
    email: emailOf(staffContact),
  }

  const latestDtw = latest ? dtwBelowMp(latest) : null
  const previous =
    latest && latestDtw != null
      ? `Previous DTW Below MP: ${fixed(latestDtw)} ${depthUnit} (${formatSheetDate(latest.observation_datetime)})`
      : ''

  const equipmentRows: Row[] = [...sensorDeployments]
    .sort((a, b) => (b.datetime_installed ? new Date(b.datetime_installed).getTime() : 0) - (a.datetime_installed ? new Date(a.datetime_installed).getTime() : 0))
    .slice(0, 2)
    .map((row) => ({
      type: text(row.sensor_type),
      model: text(row.sensor_model),
      serial: text(row.serial_no),
      cable: text(row.hanging_cable_length),
      interval: recIntervalHours(row),
      installed: formatSheetDate(row.datetime_installed),
      notes: text(row.notes),
    }))

  const siteNotes = [...((well.site_notes ?? well.notes ?? []) as Array<{ content?: string | null; created_at?: string | null } | null>)]
    .filter(Boolean)
    .map((n) => ({ parsed: splitSiteNote(n?.content), created: n?.created_at ? new Date(n.created_at).getTime() : 0 }))
    .filter((n) => n.parsed)
    .sort((a, b) => (b.parsed!.sort ?? b.created) - (a.parsed!.sort ?? a.created))
    .slice(0, 2)
    .map((n) => (n.parsed!.date ? `${n.parsed!.date}  ${n.parsed!.note}` : n.parsed!.note))
    .join('\n')

  // Site notes belong to the site, not to an observation: the newest row
  // carries them, older rows stay blank.
  if (siteNotes && lastRows[0]) lastRows[0] = { ...lastRows[0], siteNotes }

  const images = assets
    .filter((asset) => {
      const a = asset as AssetLike
      return Boolean(a?.signed_url) && typeof a?.mime_type === 'string' && a.mime_type.startsWith('image/')
    })
    .slice(0, 3)

  const readings: Row[] = ordered.slice(0, 10).map((o) => ({
    date: formatSheetDate(o.observation_datetime),
    bgs: fixed(o.depth_to_water_bgs),
    mp: fixed(o.measuring_point_height),
    status: levelStatusOf(o),
  }))

  // Chart title range: the full history the chart plots, not the printed
  // window. Callers without the adapter (render harness) fall back to the rows.
  const yearSpan = historyYearSpan ?? yearSpanOf(ordered)

  // Page-2 chart caption: the newest reading, from the same rows as the table.
  const newestReading = ordered.find((o) => isNum(o.depth_to_water_bgs))
  const lastRecorded = newestReading
    ? `Last recorded: ${fixed(newestReading.depth_to_water_bgs)} ${unitOf(
        (newestReading as { unit?: string | null }).unit
      )} (${formatSheetDate(newestReading.observation_datetime)})`
    : ''

  // 24-hour line: the well's agency (NM OSE) contact when one has a phone.
  const agencyContact = visible.find(
    (c) => /nm\s*ose|nmose|office of the state engineer/i.test(`${c?.organization ?? ''} ${c?.name ?? ''}`) && (phoneOf(c) || mobileOf(c))
  )
  const agencyPhone = agencyContact ? phoneOf(agencyContact) || mobileOf(agencyContact) : ''

  return {
    printed: formatSheetDate(printedAt),
    primaryContact,
    secondaryContact,
    lastRows,
    previous,
    equipmentRows,
    siteNotes,
    images,
    readings,
    yearSpan,
    fieldStaff,
    depthUnit,
    lastRecorded,
    agencyPhone,
  }
}

/** A water-level reading has a depth or a level status; chemistry rows have neither. */
const isWaterLevelReading = (o: Partial<IObservation>): boolean =>
  dtwBelowMp(o) != null || isNum(o.depth_to_water_bgs) || levelStatusOf(o) !== ''
