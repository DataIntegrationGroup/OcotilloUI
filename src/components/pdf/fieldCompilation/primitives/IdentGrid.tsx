/**
 * Page-1 head: sheet header (Hdr1), the identity grid with the maps QR
 * (Ident), and the label/value and band atoms they are built from.
 */
import { Image, Text, View } from '@react-pdf/renderer'
import type { ComponentProps, ReactNode } from 'react'
import type { IWell } from '@/interfaces/ocotillo'
import { fixed, grouped, plainInt, siteNameOf, text } from '../model/format'
import { fcnStyles as s } from '../styles/sheet'

type PdfStyle = NonNullable<ComponentProps<typeof View>['style']>

export const Kv = ({ k, v, style }: { k: string; v: string; style?: PdfStyle }) => (
  <View style={style ? [s.kv, style].flat() : s.kv}>
    <Text style={s.k}>{k}</Text>
    <Text style={s.v}>{v}</Text>
  </View>
)

export const Band = ({ children, type }: { children: ReactNode; type?: 'site' | 'previsit' }) => (
  <Text style={type === 'previsit' ? [s.band, s.preVisitBand] : s.band}>{children}</Text>
)

// ─── Page 1 sections ────────────────────────────────────────────────────────

export const Hdr1 = ({ printed }: { printed: string }) => (
  <View style={[s.hdr1, s.p1Block]}>
    <Text style={s.hdr1Title}>Field Compilation Notes</Text>
    <Text style={s.hdr1Date}>{printed ? `Printed ${printed}` : ''}</Text>
  </View>
)

export const Ident = ({ well, mapsQrDataUrl }: { well: IWell; mapsQrDataUrl?: string | null }) => {
  const props = well.current_location?.properties
  const utm: { easting?: number | null; northing?: number | null } =
    props?.utm_coordinates ?? {}
  const coords = well.current_location?.geometry?.coordinates as [number, number, number] | undefined

  // Mockup pass 10 `.ident-grid` (three equal tracks, row-major): Point ID |
  // Site Name (span 2); Easting | Northing | Elevation; Longitude | Latitude;
  // Well Depth | MP Height. `.idqr` (52 pt Google Maps QR) sits right of grid.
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
        <View style={[s.identRow, s.identRowGap]}>
          <Kv k="Longitude" v={coords ? coords[0].toFixed(5) : ''} style={[s.identCol, s.identColGap]} />
          <Kv k="Latitude" v={coords ? coords[1].toFixed(5) : ''} style={[s.identCol, s.identColGap]} />
          <View style={s.identCol} />
        </View>
        {/* Mockup pass 10: Well Depth / MP Height moved here from the old
            `.rf-pair` under MP Description — label + value, no rule, no box. */}
        <View style={s.identRow}>
          <Kv k="Well Depth (ft)" v={fixed(well.well_depth)} style={[s.identCol, s.identColGap]} />
          <Kv k="MP Height (ft)" v={fixed(well.measuring_point_height)} style={[s.identCol, s.identColGap]} />
          <View style={s.identCol} />
        </View>
      </View>
      {mapsQrDataUrl ? <Image src={mapsQrDataUrl} style={s.idqr} /> : null}
    </View>
  )
}
