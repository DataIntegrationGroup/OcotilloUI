import { Image, Page, Text, View } from '@react-pdf/renderer'
import type { BaseRecord } from '@refinedev/core'
import { ComponentProps, ReactNode } from 'react'
import { APP_TIMEZONE } from '@/config/time'
import { pickPrimaryAndSecondaryContact } from '@/hooks/usePrimaryAndSecondaryContact'
import { levelStatusOf, yearSpanOf } from '@/hooks/useWellCompilationData'
import type { IContact, IObservation, IWell } from '@/interfaces/ocotillo'
import type { SensorDeploymentRow } from '@/utils'
import { sanitizeContacts } from '@/utils'
import { EQUIP_COLS, LAST_COLS } from './columns'
import { FieldCompilationNotesLeaveBehindPage } from './FieldCompilationNotesLeaveBehindPage'
import { NoteSection } from './NoteSection'
import { PdfTable as Tbl } from './PdfTable'
import {
  emailOf,
  fixed,
  isNum,
  mobileOf,
  phoneOf,
  siteNameOf,
  text,
  unitOf,
} from './sheetFormat'
import { FCN_TOKENS, fcnStyles as s } from './styles'

type PdfStyle = NonNullable<ComponentProps<typeof View>['style']>

/** Fields the compilation adapter adds to an observation row (well-show path). */
type SheetObservation = Partial<IObservation> & {
  water_level_method?: string | null
  water_level_measuring_staff?: string | null
  water_level_staff_contact?: IContact
  unit?: string | null
}

type AssetLike = {
  id?: number | string
  name?: string | null
  label?: string | null
  signed_url?: string | null
  mime_type?: string | null
}
type Row = Record<string, string>

// ─── Formatting helpers ─────────────────────────────────────────────────────

export { FCN_TEAM_EMAIL, unitOf } from './sheetFormat'

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/

export const formatSheetDate = (value: string | Date | null | undefined): string => {
  if (!value) return ''
  let d: Date
  if (typeof value === 'string') {
    const m = value.match(DATE_ONLY)
    d = m
      ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12))
      : new Date(value)
  } else {
    d = value
  }
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('en-US', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
}



const grouped = (v: unknown): string => {
  if (!isNum(v)) return ''
  const str = Number.isInteger(v) ? String(v) : v.toFixed(2)
  return str.includes('.') ? str : str.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

const plainInt = (v: unknown): string => (isNum(v) ? v.toFixed(0) : '')

type NoteLike = { content?: string | null; note_type?: string | null } | null | undefined

const locationNotesOfType = (well: IWell, noteType: string): string =>
  ((well.current_location?.properties?.notes ?? []) as NoteLike[])
    .filter((note) => note?.note_type === noteType)
    .map((note) => note?.content?.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')

const newestFirst = (observations: readonly Partial<IObservation>[]) =>
  [...observations]
    .filter((o) => o.observation_datetime)
    .sort(
      (a, b) =>
        new Date(b.observation_datetime!).getTime() - new Date(a.observation_datetime!).getTime()
    )

const dtwBelowMp = (o: Partial<IObservation>): number | null =>
  isNum(o.depth_to_water_bgs) && isNum(o.measuring_point_height)
    ? o.depth_to_water_bgs + o.measuring_point_height
    : null

const recIntervalHours = (row: SensorDeploymentRow): string => {
  const units = row.recording_interval_units ?? ''
  if (row.recording_interval != null && row.recording_interval !== '' && /^h(ou)?rs?|^hours?$/i.test(units.trim()))
    return text(row.recording_interval)
  return text(row.recording_interval_display)
}

const splitSiteNote = (content?: string | null) => {
  const normalized = content?.replace(/\s+/g, ' ').trim() ?? ''
  if (!normalized) return null
  const m = normalized.match(/^(\d{4}-\d{2}-\d{2})\s*:\s*(.+)$/)
  return m
    ? { date: formatSheetDate(m[1]), sort: new Date(`${m[1]}T12:00:00Z`).getTime(), note: m[2].trim() }
    : { date: '', sort: null as number | null, note: normalized }
}

// ─── Shared building blocks ─────────────────────────────────────────────────

const Kv = ({ k, v, style }: { k: string; v: string; style?: PdfStyle }) => (
  <View style={style ? [s.kv, style].flat() : s.kv}>
    <Text style={s.k}>{k}</Text>
    <Text style={s.v}>{v}</Text>
  </View>
)

const Band = ({ children, type }: { children: ReactNode; type?: 'site' | 'previsit' }) => (
  <Text style={type === 'previsit' ? [s.band, s.preVisitBand] : s.band}>{children}</Text>
)

// ─── Page 1 sections ────────────────────────────────────────────────────────

const Hdr1 = ({ printed }: { printed: string }) => (
  <View style={[s.hdr1, s.p1Block]}>
    <Text style={s.hdr1Title}>Field Compilation Notes</Text>
    <Text style={s.hdr1Date}>{printed ? `Printed ${printed}` : ''}</Text>
  </View>
)

const Ident = ({ well, mapsQrDataUrl }: { well: IWell; mapsQrDataUrl?: string | null }) => {
  const props = well.current_location?.properties
  const utm: { easting?: number | null; northing?: number | null } =
    props?.utm_coordinates ?? {}
  const coords = well.current_location?.geometry?.coordinates as [number, number, number] | undefined

  // Mockup pass 5 `.ident-grid` (three equal tracks, row-major): Point ID |
  // Site Name (span 2); Easting | Northing | Elevation; Longitude | Latitude.
  // `.idqr` (52 pt Google Maps QR) sits to the right of the grid.
  return (
    <View style={s.ident}>
      <View style={s.identGrid}>
        <View style={[s.identRow, s.identRowGap]}>
          <Kv k="Point ID" v={text(well.name)} style={[s.identCol, s.identColGap]} />
          <Kv k="Site Name" v={siteNameOf(well)} style={s.identSpan2} />
        </View>
        <View style={[s.identRow, s.identRowGap]}>
          <Kv k="Easting" v={plainInt(utm.easting)} style={[s.identCol, s.identColGap]} />
          <Kv k="Northing" v={plainInt(utm.northing)} style={[s.identCol, s.identColGap]} />
          <Kv k="Elevation (ft)" v={grouped(props?.elevation)} style={s.identCol} />
        </View>
        <View style={s.identRow}>
          <Kv k="Longitude" v={coords ? coords[0].toFixed(5) : ''} style={[s.identCol, s.identColGap]} />
          <Kv k="Latitude" v={coords ? coords[1].toFixed(5) : ''} style={[s.identCol, s.identColGap]} />
          <View style={s.identCol} />
        </View>
      </View>
      {mapsQrDataUrl ? <Image src={mapsQrDataUrl} style={s.idqr} /> : null}
    </View>
  )
}

const Contacts = ({ primary, secondary }: { primary?: IContact; secondary?: IContact }) => (
  <View style={s.contacts}>
    <View style={[s.card, s.cardGap]}>
      <Text style={s.cardHead}>Primary Contact</Text>
      <Kv k="Name" v={text(primary?.name)} />
      <Kv k="Role / Relationship" v={text(primary?.role)} />
      <Kv k="Phone" v={phoneOf(primary)} />
      {mobileOf(primary) ? <Kv k="Mobile" v={mobileOf(primary)} /> : null}
    </View>
    <View style={s.card}>
      <Text style={s.cardHead}>Secondary Contact</Text>
      <Kv k="Name" v={text(secondary?.name)} />
      <Kv k="Role / Relationship" v={text(secondary?.role)} />
      <Kv k="Phone" v={phoneOf(secondary)} />
    </View>
  </View>
)

const Photos = ({ images }: { images: BaseRecord[] }) => (
  <View style={s.photos}>
    {(images as AssetLike[]).map((asset, i) => {
      const name = text(asset?.name)
      return (
        <View key={asset?.id ?? i} style={s.photo} wrap={false}>
          <View style={s.photoFrame}>
            <Image src={asset.signed_url ?? undefined} style={s.photoImage} />
          </View>
          <View style={s.capCol}>
            {/* Mockup pass 8: the file name stands in as the caption until Liz
                supplies real ones ("file name for now - caption eventually"). */}
            <Text style={s.cap}>{name}</Text>
          </View>
        </View>
      )
    })}
    {images.length > 0 ? <Text style={s.stackcap}>Most recently updated photos</Text> : null}
  </View>
)

/** 5a · Last Measurements — 6 columns with proportional Site Notes. */
const LastMeasurements = ({ rows, unit }: { rows: Row[]; unit: string }) => (
  <View style={[s.sect, s.lmBlock]} wrap={false}>
    <Band>Last Measurements</Band>
    <Tbl
      cols={LAST_COLS.map((c) => (c.key === 'dtw' ? { ...c, label: `DTW Below MP (${unit})` } : c))}
      rows={rows}
      cellStyle={s.lmTd}
      cellTextStyle={s.lmTdText}
    />
  </View>
)

const InstalledEquipment = ({ rows }: { rows: Row[] }) => (
  <View style={[s.sect, s.ieBlock]} wrap={false}>
    <Band>Installed Equipment</Band>
    <Tbl cols={EQUIP_COLS} rows={rows} />
  </View>
)

/** 6 · New Measurement — boxed write-on block that fills the rest of the sheet. */
const NewMeasurement = ({ previous }: { previous: string }) => (
  <View style={s.nm} wrap={false}>
    {/* Mockup `.nm > .band`: heading left, the previous reading right, one
        8 pt line on the bar itself (not a second line inside the box). */}
    <View style={s.nmBand}>
      <Text style={s.nmBandTitle}>New Measurement</Text>
      <Text style={s.nmBandPrev}>{previous}</Text>
    </View>
    <View style={s.nmbox}>
      {/* Mockup pass 8: Date and Staff are single-line fields — the label sits
          beside its write space instead of above it, and the continuous rule
          under them is gone. The grid below takes the freed height. */}
      <View style={[s.wrow, s.nmItem]}>
        <WInline label="Date (MM/DD/YYYY)" bare />
        <WInline label="Staff" bare last />
      </View>
      <View style={[s.mgrid, s.nmItem]}>
        <View style={s.mgridHeadRow}>
          {['', 'M1', 'M2', 'M3', 'M4', 'M5'].map((h, i) => (
            <View
              key={h || 'corner'}
              style={i === 5 ? [s.mgridTh, { borderRightColor: FCN_TOKENS.rule }] : s.mgridTh}
            >
              <Text style={s.thText}>{h}</Text>
            </View>
          ))}
        </View>
        {NM_ROWS.map((label) => (
          <View key={label} style={s.mgridRow}>
            <View style={[s.mgridCell, s.mgridRlCell]}>
              <Text style={s.mgridRlText}>{label}</Text>
            </View>
            {[1, 2, 3, 4, 5].map((m) => (
              <View key={m} style={[s.mgridCell, s.mgridW]} />
            ))}
          </View>
        ))}
      </View>
      {/* Mockup: Method | Level Status inline rules, then `.nm-notes`: the
          one expanding field, a plain box that takes the remaining height. */}
      <View style={[s.wrow, s.nmItem]}>
        <WInline label="Method" />
        <WInline label="Level Status" last />
      </View>
      <View style={s.gnField}>
        <Text style={s.gnLabel}>Notes</Text>
        <View style={s.gnArea} />
      </View>
    </View>
  </View>
)

// Mockup pass 5: five rows, Time first; the correction rows were removed.
const NM_ROWS = ['Time (24 h)', 'Hold (ft)', 'Cut (ft)', 'DTW Below MP (ft)', 'DTW BGS (ft)']

// Mockup `.wf.inl`: bold label with a 12 pt rule filling the rest of the cell.
// `bare` is `.wbox.line.bare` — the label sits beside an empty 12 pt write space
// with no rule of its own (pass 8 Date / Staff).
const WInline = ({ label, last, bare }: { label: string; last?: boolean; bare?: boolean }) => (
  <View
    style={
      bare
        ? [s.wInlineCellBare, last ? {} : s.wInlineGap]
        : last
          ? s.wInlineCell
          : [s.wInlineCell, s.wInlineGap]
    }
  >
    <Text style={bare ? [s.wInlineLabel, s.wInlineLabelBare] : s.wInlineLabel}>{label}</Text>
    {bare ? <View style={s.wInlineBareBox} /> : <View style={s.wRule} />}
  </View>
)

// ─── Data shaping (pure) ────────────────────────────────────────────────────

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

export type FieldSheetModel = ReturnType<typeof buildFieldSheetModel>

/** A water-level reading has a depth or a level status; chemistry rows have neither. */
const isWaterLevelReading = (o: Partial<IObservation>): boolean =>
  dtwBelowMp(o) != null || isNum(o.depth_to_water_bgs) || levelStatusOf(o) !== ''

export interface FieldCompilationNotesPageProps {
  well: IWell
  contacts: IContact[]
  assets: BaseRecord[]
  observations: readonly Partial<IObservation>[]
  sensorDeployments: SensorDeploymentRow[]
  hydrographImage?: string | null
  sampleMethodsBySampleId: Record<number, string>
  staffBySampleId?: Record<string, string>
  includeConfidentialContacts: boolean
  qrDataUrl?: string
  /** Page-1 Google Maps QR (ident block). Empty -> not drawn. */
  mapsQrDataUrl?: string | null
  /** Page 2 (owner leave-behind); printed only when true. */
  includeOwnerPage?: boolean
  /**
   * 24-hour line on page 2. Falls back to the well's NM OSE contact phone
   * (`agencyPhone`); with neither, the line is omitted.
   */
  hotlinePhone?: string
  /** Backend-resolved staff contact for page 2; wins over the name match. */
  fieldStaffContact?: IContact
  /** Full-history year span from the compilation adapter (chart title). */
  yearSpan?: string
  /** Page-1 "Printed" date; omitted -> now. Fixed by the render harness. */
  printedAt?: Date
}

const FieldCompilationNotesPage = ({
  well,
  contacts,
  assets,
  observations,
  sensorDeployments,
  hydrographImage,
  sampleMethodsBySampleId,
  staffBySampleId,
  includeConfidentialContacts,
  includeOwnerPage,
  qrDataUrl,
  mapsQrDataUrl,
  hotlinePhone,
  fieldStaffContact,
  yearSpan,
  printedAt,
}: FieldCompilationNotesPageProps) => {
  const m = buildFieldSheetModel({
    well,
    contacts,
    assets,
    observations,
    sensorDeployments,
    sampleMethodsBySampleId,
    staffBySampleId,
    includeConfidentialContacts,
    yearSpan,
    printedAt,
  })

  // Page-1 top row is a two-column split only when there is something to show
  // in the rail; an empty rail is dead space.
  const hasPhotos = m.images.length > 0

  return (
    <>
      <Page size="LETTER" style={s.page}>
        <Hdr1 printed={m.printed} />
        <View style={s.top}>
          {/* Photos are the only reason the top row is split: with none on file
              the main column takes the full width and the freed height flows
              into the ruled measurement area below (Rob, 2026-11-28). */}
          <View style={hasPhotos ? s.fnMain : s.fnMainWide}>
            <Ident well={well} mapsQrDataUrl={mapsQrDataUrl} />
            <Contacts primary={m.primaryContact} secondary={m.secondaryContact} />
            <NoteSection
              locationNotes={locationNotesOfType(well, 'General')}
              directions={locationNotesOfType(well, 'Directions')}
              mpDescription={text(well.measuring_point_description)}
              wellDepth={fixed(well.well_depth)}
              mpHeight={fixed(well.measuring_point_height)}
            />
          </View>
          {hasPhotos ? <Photos images={m.images} /> : null}
        </View>
        <LastMeasurements rows={m.lastRows} unit={m.depthUnit} />
        <InstalledEquipment rows={m.equipmentRows} />
        <NewMeasurement previous={m.previous} />
      </Page>

      {includeOwnerPage === true && (
        <FieldCompilationNotesLeaveBehindPage
          well={well}
          model={m}
          hydrographImage={hydrographImage}
          qrDataUrl={qrDataUrl}
          hotlinePhone={hotlinePhone}
          fieldStaffContact={fieldStaffContact}
        />
      )}
    </>
  )
}

export default FieldCompilationNotesPage
