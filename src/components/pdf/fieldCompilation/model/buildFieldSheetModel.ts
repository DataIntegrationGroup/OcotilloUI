import type { BaseRecord } from '@refinedev/core'
import { pickPrimaryAndSecondaryContact } from './contacts'
import { levelStatusOf } from './status'
import type { IContact, IObservation, IWell } from '@/interfaces/ocotillo'
import type { SensorDeploymentRow } from '@/utils/SensorDeploymentRows'
import { sanitizeContact, sanitizeContacts } from '@/utils/accessControl'
import {
  depthCellText,
  dtwBelowMp,
  fixed,
  formatSheetDate,
  isGroundwaterObservation,
  isNum,
  measuringNotesText,
  mobileOf,
  newestFirst,
  recIntervalHours,
  recIntervalIsHourly,
  splitSiteNote,
  text,
  unitOf,
  wiInt,
  wiMicGain,
  yearSpanOf,
} from './format'
import type { AssetLike, EquipmentItem, Row, SheetObservation } from './types'

export const READINGS_ROW_LIMIT = 10

export const buildFieldSheetModel = ({
  well,
  contacts,
  assets,
  observations,
  sensorDeployments,
  sampleMethodsBySampleId,
  sampleContactsBySampleId,
  fieldStaffContact,
  yearSpan: historyYearSpan,
  printedAt = new Date(),
  includeConfidentialContacts = false,
}: {
  well: IWell
  contacts: IContact[]
  assets: BaseRecord[]
  observations: readonly Partial<IObservation>[]
  sensorDeployments: SensorDeploymentRow[]
  sampleMethodsBySampleId: Record<number, string>
  sampleContactsBySampleId?: Record<string, IContact | null | undefined>
  fieldStaffContact?: IContact | undefined
  yearSpan?: string
  includeConfidentialContacts: boolean
  printedAt?: Date
}) => {
  const visible = sanitizeContacts(contacts, includeConfidentialContacts)
  const { primaryContact, secondaryContact } = pickPrimaryAndSecondaryContact(visible)
  const ordered = waterLevelReadings(observations)

  const latest = ordered[0]
  const depthUnit = unitOf((latest as { unit?: string | null } | undefined)?.unit)

  const lastRows: Row[] = ordered.slice(0, 2).map((o) => {
    const sampleContact =
      o.sample_id != null
        ? sampleContactsBySampleId?.[String(o.sample_id)]
        : undefined
    const contactStaff = sampleContact
      ? text(sanitizeContact(sampleContact, includeConfidentialContacts).name)
      : ''
    const fallbackStaff = includeConfidentialContacts
      ? text((o as SheetObservation).water_level_measuring_staff)
      : ''
    return {
      date: formatSheetDate(o.observation_datetime),
      dtw: depthCellText(dtwBelowMp(o), o.unit, depthUnit),
      method: (o.sample_id != null ? text(sampleMethodsBySampleId[o.sample_id]) : '') || text((o as SheetObservation).water_level_method),
      status: levelStatusOf(o),
      staff: contactStaff || fallbackStaff,
      siteNotes: '',
    }
  })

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
      fact(recIntervalIsHourly(row) ? 'Rec Interval (hr)' : 'Rec Interval', recIntervalHours(row))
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
      return { name, facts, settings, notes: text(row.deployment_notes ?? row.notes) }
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

  if (siteNotes) {
    if (lastRows[0]) lastRows[0] = { ...lastRows[0], siteNotes }
    else lastRows.push({ date: '', dtw: '', method: '', status: '', staff: '', siteNotes })
  }

  const staffContact = fieldStaffContact
    ? sanitizeContact(fieldStaffContact, includeConfidentialContacts)
    : undefined
  const lastDepthReading = ordered.find((o) => isNum(o.depth_to_water_bgs))

  const images = assets
    .filter((asset) => {
      const a = asset as AssetLike
      return Boolean(a?.signed_url) && typeof a?.mime_type === 'string' && a.mime_type.startsWith('image/')
    })
    .slice(0, 3)

  return {
    printed: formatSheetDate(printedAt),
    primaryContact,
    secondaryContact,
    lastRows,
    previous,
    equipment,
    siteNotes,
    measuringNotes: measuringNotesText(well),
    images,
    depthUnit,
    readings: ordered.slice(0, READINGS_ROW_LIMIT).map((o) => ({
      date: formatSheetDate(o.observation_datetime),
      bgs: fixed(o.depth_to_water_bgs),
      status: levelStatusOf(o),
    })),
    lastRecorded: lastDepthReading
      ? `Last recorded: ${fixed(lastDepthReading.depth_to_water_bgs)} ${unitOf(lastDepthReading.unit)} (${formatSheetDate(lastDepthReading.observation_datetime)})`
      : '',
    fieldStaff: staffContact
      ? { name: text(staffContact.name), mobile: mobileOf(staffContact) }
      : undefined,
    yearSpan: historyYearSpan ?? yearSpanOf(ordered, printedAt.getFullYear()),
  }
}

const isWaterLevelReading = (o: Partial<IObservation>): boolean =>
  dtwBelowMp(o) != null ||
  isNum(o.depth_to_water_bgs) ||
  levelStatusOf(o) !== '' ||
  isGroundwaterObservation(o)

export const waterLevelReadings = (
  observations: readonly Partial<IObservation>[]
): Partial<IObservation>[] => newestFirst(observations).filter(isWaterLevelReading)
