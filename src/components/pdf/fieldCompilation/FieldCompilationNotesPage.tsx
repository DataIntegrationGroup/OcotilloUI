import { Image, Page, Path, Rect, Svg, Text, View } from '@react-pdf/renderer'
import type { BaseRecord } from '@refinedev/core'
import { ComponentProps, ReactNode } from 'react'
import { APP_TIMEZONE } from '@/config/time'
import { pickPrimaryAndSecondaryContact } from '@/hooks/usePrimaryAndSecondaryContact'
import { levelStatusOf, yearSpanOf } from '@/hooks/useWellCompilationData'
import type { IContact, IObservation, IWell } from '@/interfaces/ocotillo'
import type { SensorDeploymentRow } from '@/utils'
import { sanitizeContacts } from '@/utils'
import { formatPhone } from '@/utils/FormatPhone'
import { buildWeaverLocationUrl } from '@/utils/wellPublicUrls'
import {
  FCN_TOKENS,
  FONT,
  FONT_BOLD,
  RULE_PITCH,
  fcnStyles as s,
} from './styles'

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

const isNum = (v: unknown): v is number => typeof v === 'number' && !Number.isNaN(v)

const fixed = (v: unknown, digits = 2): string => (isNum(v) ? v.toFixed(digits) : '')

const grouped = (v: unknown): string => {
  if (!isNum(v)) return ''
  const str = Number.isInteger(v) ? String(v) : v.toFixed(2)
  return str.includes('.') ? str : str.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

const plainInt = (v: unknown): string => (isNum(v) ? v.toFixed(0) : '')

/**
 * Bureau 24-hour line. No API field carries it yet, so this is the placeholder
 * the sheet prints; the real number is expected to come from the database
 * (Rob, 2026-11-22). Callers can override with the `hotlinePhone` prop.
 */
export const FCN_HOTLINE_PHONE = '(575) 555-0199'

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

const text = (v: unknown): string => {
  if (v == null) return ''
  const str = String(v).trim()
  return str === '-' ? '' : str
}

const siteNameOf = (well: IWell): string =>
  text(
    well.alternate_ids?.find(
      (alt) =>
        alt.relation?.toLowerCase() === 'same_as' &&
        alt.alternate_organization?.toLowerCase() === 'nmbgmr'
    )?.alternate_id ?? well.alternate_ids?.[0]?.alternate_id
  )

// Same pick as well-show.tsx (NMOSE + OSEPOD); any NMOSE id is the fallback.
const oseOf = (well: IWell): string => {
  const ose = (well.alternate_ids ?? []).filter((alt) => alt?.alternate_organization === 'NMOSE')
  return text((ose.find((alt) => alt.relation === 'OSEPOD') ?? ose[0])?.alternate_id)
}

type NoteLike = { content?: string | null; note_type?: string | null } | null | undefined

const locationNotesOfType = (well: IWell, noteType: string): string =>
  ((well.current_location?.properties?.notes ?? []) as NoteLike[])
    .filter((note) => note?.note_type === noteType)
    .map((note) => note?.content?.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')

const isMobile = (type?: string | null) => /mobile|cell/i.test(type ?? '')

const phoneOf = (contact?: IContact): string => {
  const p = contact?.phones?.find((ph) => ph?.phone_number?.trim() && !isMobile(ph.phone_type))
  return p ? formatPhone(p.phone_number.trim()) : ''
}

const mobileOf = (contact?: IContact): string => {
  const p = contact?.phones?.find((ph) => ph?.phone_number?.trim() && isMobile(ph.phone_type))
  return p ? formatPhone(p.phone_number.trim()) : ''
}

const emailOf = (contact?: IContact): string => text(contact?.emails?.[0]?.email)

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

type Col = { label: string; key: string; num?: boolean; flex?: number }

const Tbl = ({ cols, rows, style }: { cols: Col[]; rows: Row[]; style?: PdfStyle }) => {
  // Mockup tables are CSS grids: tracks are exact fr shares of the row width.
  // Flex-grow over `flexBasis: 0` instead distributes only the space left after
  // each cell's padding/border, so the tracks drift right by up to 10 pt.
  const fr = cols.reduce((sum, c) => sum + (c.flex ?? 1), 0)
  const track = (c: Col): PdfStyle => ({
    width: `${((((c.flex ?? 1) / fr) * 100)).toFixed(4)}%`,
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    minWidth: 0,
  })
  return (
    <View style={style ? [s.tbl, style].flat() : s.tbl}>
    <View style={s.tblRow}>
      {cols.map((c, i) => (
        <View
          key={c.key}
          style={[
            i === cols.length - 1 ? [s.th, s.thEnd] : s.th,
            c.num ? s.thNum : {},
            track(c),
          ]}
        >
          <Text style={c.num ? [s.thText, s.thNumText] : s.thText}>{c.label}</Text>
        </View>
      ))}
    </View>
    {rows.map((row, r) => (
      <View key={r} style={s.tblRow} wrap={false}>
        {cols.map((c) => {
          const cell: PdfStyle[] = [s.td]
          return (
            <View
              key={c.key}
              style={[cell, track(c)]}
            >
              <Text style={c.num ? [s.tdText, s.num] : s.tdText}>{row[c.key] ?? ''}</Text>
            </View>
          )
        })}
      </View>
    ))}
    </View>
  )
}

/**
 * Mockup `.ruled-field`: 74 pt label beside a text area. Pass 4/5 (Liz,
 * 2026-11-30) dropped the writing rules: `plain` is text only, `boxed` is the
 * Pre-Visit write-in box (`.rule-area.boxed.plain`, .75 pt, 1.5 pt radius).
 */
const RuledField = ({
  label,
  value,
  lines,
  boxed,
}: {
  label: string
  value: string
  lines: number
  boxed?: boolean
}) => (
  <View style={s.ruledField} wrap={false}>
    <Text style={s.ruledLabel}>{label}</Text>
    <View style={[s.ruledArea, boxed ? s.ruledBoxed : {}, { minHeight: lines * RULE_PITCH }]}>
      <Text style={s.ruledText}>{value}</Text>
    </View>
  </View>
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

const RuledBlocks = ({ well }: { well: IWell }) => (
  <>
    {/* No Pre-Visit note type exists in the backend yet, so this field prints
        blank by design — it is where pre-visit notes will go once recorded
        (Rob, 2026-11-22). */}
    <RuledField label="Pre-Visit Notes" value="" lines={3} boxed />
    <RuledField label="Location Notes" value={locationNotesOfType(well, 'General')} lines={3} />
    <RuledField label="Directions" value={locationNotesOfType(well, 'Directions')} lines={3} />
    <RuledField label="MP Description" value={text(well.measuring_point_description)} lines={2} />
    {/* Mockup pass 7 `.rf-pair`: the pair returns under MP Description as label
        + value with no writing rule (pass 5 read Liz's note as "drop the
        fields"; she meant the rules). Page 2's info band keeps its own copy. */}
    <View style={s.rfPair}>
      <View style={[s.ruledField, s.rfPairCellLeft]}>
        <Text style={s.ruledLabel}>Well Depth (ft)</Text>
        <View style={[s.ruledArea, { minHeight: RULE_PITCH }]}>
          <Text style={s.ruledText}>{fixed(well.well_depth)}</Text>
        </View>
      </View>
      <View style={[s.ruledField, s.rfPairCellRight]}>
        <Text style={s.ruledLabel}>MP Height (ft)</Text>
        <View style={[s.ruledArea, { minHeight: RULE_PITCH }]}>
          <Text style={s.ruledText}>{fixed(well.measuring_point_height)}</Text>
        </View>
      </View>
    </View>
  </>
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

// Proportions mirror the mockup grid (0.9fr 1.1fr 0.8fr 0.9fr 0.7fr 2.4fr) — the
// wider DTW column is what keeps "DTW BELOW MP (FT)" on one line.
const LAST_COLS: Col[] = [
  { key: 'date', label: 'Date', flex: 0.9 },
  { key: 'dtw', label: 'DTW Below MP (ft)', num: true, flex: 1.1 },
  { key: 'method', label: 'Method', flex: 0.8 },
  { key: 'status', label: 'Level Status', flex: 0.9 },
  { key: 'staff', label: 'Staff', flex: 0.7 },
  { key: 'siteNotes', label: 'Site Notes', flex: 2.4 },
]

// Mockup pass 7 `.tbl` grid for installed equipment: 1.08 1.02 1.02 1.21 1.18
// 1.02 .87 fr. The proportions are what keep "Cable Length (ft)" and
// "Rec Interval (hr)" on one header line while the notes column still wraps.
const EQUIP_COLS: Col[] = [
  { key: 'type', label: 'Equipment Type', flex: 1.08 },
  { key: 'model', label: 'Model', flex: 1.02 },
  { key: 'serial', label: 'Serial No', flex: 1.02 },
  { key: 'cable', label: 'Cable Length (ft)', num: true, flex: 1.21 },
  { key: 'interval', label: 'Rec Interval (hr)', num: true, flex: 1.18 },
  { key: 'installed', label: 'Installed', flex: 1.02 },
  { key: 'notes', label: 'Notes', flex: 0.87 },
]

/** 5a · Last Measurements — 6 columns with proportional Site Notes. */
const LastMeasurements = ({ rows, unit }: { rows: Row[]; unit: string }) => (
  <View style={[s.sect, s.p1Block]} wrap={false}>
    <Band>Last Measurements</Band>
    <Tbl
      cols={LAST_COLS.map((c) => (c.key === 'dtw' ? { ...c, label: `DTW Below MP (${unit})` } : c))}
      rows={rows}
    />
  </View>
)

const InstalledEquipment = ({ rows }: { rows: Row[] }) => (
  <View style={[s.sect, s.p1Block]} wrap={false}>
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
    <Text style={s.wInlineLabel}>{label}</Text>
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

/** A water-level reading has a depth or a level status; chemistry rows have neither. */
const isWaterLevelReading = (o: Partial<IObservation>): boolean =>
  dtwBelowMp(o) != null || isNum(o.depth_to_water_bgs) || levelStatusOf(o) !== ''

// ─── Page 2 — Owner leave-behind ────────────────────────────────────────────

const Logo = () => (
  <Svg width={80} height={50} viewBox="0 0 80 50" style={s.hdr2Logo}>
    <Rect width={80} height={50} rx={3} fill="#1b4f72" />
    <Path d="M8 32 L19 15 L25 24 L31 17 L42 32 Z" fill="#8fb8d4" />
    <Path d="M8 36 q4.5 -3 9 0 t9 0 t9 0 t9 0" fill="none" stroke="#fff" strokeWidth={1.6} />
    <Text x={47} y={22} fill="#fff" style={{ fontSize: 7.5, ...FONT_BOLD }}>NMBG</Text>
    <Text x={47} y={31} fill="#cfe0ec" style={{ fontSize: 5.2, fontFamily: FONT }}>Geology &amp;</Text>
    <Text x={47} y={38} fill="#cfe0ec" style={{ fontSize: 5.2, fontFamily: FONT }}>Mineral Res.</Text>
  </Svg>
)

const InfoKv = ({ k, v, gap, flex }: { k: string; v: string; gap?: boolean; flex?: number }) => (
  <View style={[gap ? [s.fnInfoKv, s.fnInfoKvGap] : s.fnInfoKv, flex != null ? { flex } : {}].flat()}>
    <Text style={s.fnInfoK}>{k}</Text>
    <Text style={s.fnInfoV}>{v}</Text>
  </View>
)

// Mockup `.tbl` grid is `1.1fr 1.4fr 1fr`; MP Height is a well attribute (header
// + page-2 info block), not a per-reading column, so the table stays 3 columns.
const READING_COLS: Col[] = [
  // Mockup pass 5 `.tbl` grid: 0.6fr 0.95fr 1.85fr.
  { key: 'date', label: 'Date', flex: 0.6 },
  { key: 'bgs', label: 'Depth to water below ground surface (ft)', num: true, flex: 0.95 },
  { key: 'status', label: 'Level Status', flex: 1.85 },
]

const OwnerPage = ({
  well,
  model,
  hydrographImage,
  qrDataUrl,
  hotlinePhone,
  fieldStaffContact,
}: {
  well: IWell
  model: ReturnType<typeof buildFieldSheetModel>
  hydrographImage?: string | null
  qrDataUrl?: string
  hotlinePhone?: string
  /** Backend-resolved staff contact for this well; when present it wins over
   *  the name match against the well's loaded contacts. */
  fieldStaffContact?: IContact
}) => {
  const siteName = siteNameOf(well)
  const depth = fixed(well.well_depth)
  const mpHeight = fixed(well.measuring_point_height)
  const fieldStaff = fieldStaffContact
    ? {
        name: text(fieldStaffContact.name) || model.fieldStaff.name,
        mobile: mobileOf(fieldStaffContact),
        email: emailOf(fieldStaffContact),
      }
    : model.fieldStaff
  const weaverUrl = buildWeaverLocationUrl(well.name)
  return (
    <Page size="LETTER" style={s.page}>
      <View style={[s.hdr2, s.p2Block]}>
        <Logo />
        <View style={{ flex: 1 }}>
          <Text style={s.hdr2Title}>{`Your Well: ${siteName || text(well.name)}`}</Text>
          <Text style={s.hdr2Sub}>Healy Collaborative Groundwater Monitoring Network</Text>
        </View>
      </View>

      <View style={[s.fnInfo, s.p2Block]}>
        {/* Mockup `.fn-info .row`: 1.05fr 0.975fr 0.975fr tracks. OSE # has no
            backend field on this path, so it prints blank. */}
        <View style={[s.fnInfoRow, s.fnInfoRowGap]}>
          <InfoKv k="Site Name" v={siteName} gap flex={1.05} />
          <InfoKv k="Well Depth" v={depth ? `${depth} ${unitOf(well.well_depth_unit)}` : ''} gap flex={0.975} />
          <InfoKv k="MP Height" v={mpHeight ? `${mpHeight} ${unitOf(well.measuring_point_height_unit)}` : ''} flex={0.975} />
        </View>
        <View style={s.fnInfoRow}>
          <InfoKv k="Point ID" v={text(well.name)} gap flex={1.05} />
          <InfoKv k="OSE #" v={oseOf(well)} gap flex={0.975} />
          <View style={{ flex: 0.975 }} />
        </View>
      </View>

      {/* Mockup `.hyd` → `.tm`: the two cards sit 2 pt apart, so the chart card
          carries no bottom margin and the pass-8 SVG offset comes out of the
          gap below it, not out of the page. */}
      <View style={s.hydbox} wrap={false}>
        {/* Chart title only — the mockup (pass 6 line 2162) carries only Depth to Water · 2018–2026 */}
        <View style={s.hydTitleRow}>
          <Text style={s.hydTitle}>{model.yearSpan ? `Depth to Water · ${model.yearSpan}` : 'Depth to Water'}</Text>
        </View>
        {hydrographImage ? (
          <Image src={hydrographImage} style={s.hydImage} />
        ) : (
          <View style={[s.hydEmpty, { alignItems: 'center', justifyContent: 'center' }]}>
            <Text style={{ fontSize: 9, color: FCN_TOKENS.muted }}>Hydrograph unavailable</Text>
          </View>
        )}
      </View>

      {/* Mockup pass 6 `.tm`: title row — Today's Measurement left, last recorded right */}
      <View style={[s.tm, { marginBottom: 8.4 }]} wrap={false}>
        <View style={s.tmHead}>
          <Text style={s.tmTitle}>Today's Measurement</Text>
          {model.lastRecorded ? <Text style={s.tmPrev}>{model.lastRecorded}</Text> : null}
        </View>
        <Text style={s.tmSub}>Your water level measured on this visit:</Text>
        <View style={s.tmLine}>
          {/* Mockup pass 8 `.tm-line .d{flex:0 0 50%}`: Date takes half the
              write line, so Depth to water starts at the midpoint (Liz: "shift
              DTW to make room for date"). */}
          <View style={s.tmDateCell}>
            <Text style={s.tmLabel}>Date:</Text>
          </View>
          <Text style={s.tmLabel}>Depth to water:</Text>
          <Text style={[s.tmLabel, s.tmUnit]}>{model.depthUnit}</Text>
        </View>
      </View>

      <Tbl
        cols={READING_COLS.map((c) =>
          c.key === 'bgs' ? { ...c, label: `Depth to water below ground surface (${model.depthUnit})` } : c
        )}
        rows={model.readings}
        style={[s.p2Block, { marginBottom: 6 }]}
      />

      {/* Mockup `.foot`: 6 pt above the rule, and the block is bottom-pinned,
          so the 14 pt the pass-8 chart added has to come out of the gap, not
          the footer. */}
      <View style={s.foot} wrap={false}>
        <View style={s.footR1}>
          <View style={s.qrblk}>
            <Text style={s.qrLead}>See your well data online</Text>
            {qrDataUrl ? (
              <Image src={qrDataUrl} style={s.qrImage} />
            ) : (
              <View style={s.qrPlaceholder}><Text style={{ fontSize: 7 }}>QR</Text></View>
            )}
            <Text style={s.qrUrl}>{weaverUrl ? weaverUrl.replace(/^https?:\/\//, '') : ''}</Text>
          </View>
          <View style={s.ask}>
            <Text style={s.askQ}>For questions?</Text>
            <Text style={s.askLine}>New Mexico Bureau of Geology &amp; Mineral Resources</Text>
            {fieldStaff.name ? (
              <Text style={s.askLine}>
                <Text style={s.k}>Measured by</Text>
                {`  ${fieldStaff.name}${fieldStaff.mobile ? ` · ${fieldStaff.mobile}` : ''}`}
              </Text>
            ) : null}
            {/* Mockup pass 7 drops the street address, and the 24-hour line only
                prints when a caller supplies a real number — the placeholder
                agency number no longer stands in for one. */}
            {hotlinePhone ? (
              <Text style={s.askLine}>
                <Text style={s.k}>24-hour line</Text>
                {`  ${hotlinePhone}`}
              </Text>
            ) : null}
          </View>
        </View>
        <View style={s.emails}>
          <Text style={s.emailText}>{FCN_TEAM_EMAIL}</Text>
          {fieldStaff.email ? <Text style={s.emailText}>{fieldStaff.email}</Text> : null}
        </View>
      </View>
    </Page>
  )
}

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
  includeOwnerPage?: boolean
  /** 24-hour line printed on page 2; defaults to FCN_HOTLINE_PHONE. */
  hotlinePhone?: string
  /** Backend-resolved staff contact for page 2; wins over the name match. */
  fieldStaffContact?: IContact
  /** Full-history year span from the compilation adapter (chart title). */
  yearSpan?: string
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
            <RuledBlocks well={well} />
          </View>
          {hasPhotos ? <Photos images={m.images} /> : null}
        </View>
        <LastMeasurements rows={m.lastRows} unit={m.depthUnit} />
        <InstalledEquipment rows={m.equipmentRows} />
        <NewMeasurement previous={m.previous} />
      </Page>

      {includeOwnerPage !== false && (
        <OwnerPage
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
