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
  recIntervalHours,
  splitSiteNote,
  text,
  unitOf,
  wiInt,
  wiMicGain,
} from './format'
import type { AssetLike, EquipmentItem, Row, SheetObservation } from './types'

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
  yearSpan?: string
  printedAt?: Date
}) => {
  const visible = sanitizeContacts(contacts, includeConfidentialContacts)
  const { primaryContact, secondaryContact } = pickPrimaryAndSecondaryContact(visible)
  const ordered = newestFirst(observations).filter(isWaterLevelReading)

  const lastRows: Row[] = ordered.slice(0, 2).map((o) => {
    return {
      date: formatSheetDate(o.observation_datetime),
      dtw: fixed(dtwBelowMp(o)),
      method: (o.sample_id != null ? text(sampleMethodsBySampleId[o.sample_id]) : '') || text((o as SheetObservation).water_level_method),
      status: levelStatusOf(o),
      staff: (o.sample_id != null ? text(staffBySampleId?.[String(o.sample_id)]) : '') || text((o as SheetObservation).water_level_measuring_staff),
      siteNotes: '',
    }
  })

  const latest = ordered[0]
  const depthUnit = unitOf((latest as { unit?: string | null } | undefined)?.unit)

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

  const equipment: EquipmentItem[] = [...sensorDeployments]
    .filter((row) => !row.isUnattached && !text(row.datetime_removed))
    .sort((a, b) => (b.datetime_installed ? new Date(b.datetime_installed).getTime() : 0) - (a.datetime_installed ? new Date(a.datetime_installed).getTime() : 0))
    .slice(0, 2)
    .map((row) => {
      const name = text(row.sensor_type) || text(row.sensor_name)
      const facts: Array<[string, string]> = []
      const fact = (label: string, value: string) => {
        if (value.trim()) facts.push([label, value])
      }
      fact('Model', text(row.sensor_model))
      fact('Serial No', text(row.serial_no))
      fact('Cable Length (ft)', text(row.hanging_cable_length))
      fact('Rec Interval (hr)', recIntervalHours(row))
      fact('Installed', formatSheetDate(row.datetime_installed))
      const settings: Array<[string, string]> = []
      const setting = (label: string, value: string) => {
        if (value.trim()) settings.push([label, value])
      }
      setting('Min Sound Depth', wiInt(row.nma_WI_MinSoundDepth))
      setting('Start Frequency', wiInt(row.nma_WI_StartFrequency))
      setting('End Frequency', wiInt(row.nma_WI_EndFrequency))
      setting('Magnitude', wiInt(row.nma_WI_Magnitude))
      setting('Mic Gain', wiMicGain(row.nma_WI_MicGain))
      return { name, facts, settings, notes: text(row.notes) }
    })
    .filter((item) => Boolean(item.name))

  const siteNotes = [...((well.site_notes ?? well.notes ?? []) as Array<{ content?: string | null; created_at?: string | null } | null>)]
    .filter(Boolean)
    .map((n) => ({ parsed: splitSiteNote(n?.content), created: n?.created_at ? new Date(n.created_at).getTime() : 0 }))
    .filter((n) => n.parsed)
    .sort((a, b) => (b.parsed!.sort ?? b.created) - (a.parsed!.sort ?? a.created))
    .slice(0, 2)
    .map((n) => (n.parsed!.date ? `${n.parsed!.date}  ${n.parsed!.note}` : n.parsed!.note))
    .join('\n')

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

  const yearSpan = historyYearSpan ?? yearSpanOf(ordered)

  const newestReading = ordered.find((o) => isNum(o.depth_to_water_bgs))
  const lastRecorded = newestReading
    ? `Last recorded: ${fixed(newestReading.depth_to_water_bgs)} ${unitOf(
        (newestReading as { unit?: string | null }).unit
      )} (${formatSheetDate(newestReading.observation_datetime)})`
    : ''

  return {
    printed: formatSheetDate(printedAt),
    primaryContact,
    secondaryContact,
    lastRows,
    previous,
    equipment,
    siteNotes,
    images,
    readings,
    yearSpan,
    fieldStaff,
    depthUnit,
    lastRecorded,
  }
}

const isWaterLevelReading = (o: Partial<IObservation>): boolean =>
  dtwBelowMp(o) != null || isNum(o.depth_to_water_bgs) || levelStatusOf(o) !== ''
