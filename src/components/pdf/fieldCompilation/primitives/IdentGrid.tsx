import { Image, View } from '@react-pdf/renderer'
import type { ComponentProps, ReactNode } from 'react'
import type { IWell } from '@/interfaces/ocotillo'
import { fixed, grouped, plainInt, siteNameOf, text, unitOf } from '../model/format'
import { KV_LABEL_GAP, IDENT_QR_RESERVE } from '../styles/layout'
import { fcnStyles as s } from '../styles/sheet'
import { FcnText } from './FcnText'
import { measureStyledText, resolveTypography } from './fitText'

type PdfStyle = NonNullable<ComponentProps<typeof View>['style']>

export const Kv = ({
  k,
  v,
  style,
  width,
}: {
  k: string
  v: string
  style?: PdfStyle
  width: number
}) => {
  const labelWidth = measureStyledText(k, s.k)
  const valueWidth = width - labelWidth - KV_LABEL_GAP
  const valueType = resolveTypography(s.v)
  return (
    <View style={style ? [s.kv, style].flat() : s.kv}>
      <FcnText style={s.k}>{k}</FcnText>
      <FcnText
        style={s.v}
        fit={{
          width: valueWidth,
          height: valueType.fontSize * valueType.lineHeight,
          lines: 1,
        }}
      >
        {v}
      </FcnText>
    </View>
  )
}

export const Band = ({ children, type }: { children: ReactNode; type?: 'site' | 'previsit' }) => (
  <FcnText style={type === 'previsit' ? [s.band, s.preVisitBand] : s.band}>{children}</FcnText>
)

export const Hdr1 = ({ printed }: { printed: string }) => (
  <View style={[s.hdr1, s.p1Block]}>
    <FcnText style={s.hdr1Title}>Field Compilation Notes</FcnText>
    <FcnText style={s.hdr1Date}>{printed ? `Printed ${printed}` : ''}</FcnText>
  </View>
)

export const Ident = ({
  well,
  mapsQrDataUrl,
  width,
}: {
  well: IWell
  mapsQrDataUrl?: string | null
  width: number
}) => {
  const props = well.current_location?.properties
  const utm: { easting?: number | null; northing?: number | null } =
    props?.utm_coordinates ?? {}
  const coords = well.current_location?.geometry?.coordinates as [number, number, number] | undefined
  const gridWidth = width - (mapsQrDataUrl ? IDENT_QR_RESERVE : 0)
  const col = (gridWidth - 16) / 3
  const span2 = col * 2 + 8

  return (
    <View style={s.ident}>
      <View style={s.identGrid}>
        <View style={[s.identRow, s.identRowGap]}>
          <Kv k="Point ID" v={text(well.name)} style={[s.identCol, s.identColGap]} width={col} />
          <Kv k="Site Name" v={siteNameOf(well)} style={s.identSpan2} width={span2} />
        </View>
        <View style={[s.identRow, s.identRowGap]}>
          <Kv k="Easting" v={plainInt(utm.easting)} style={[s.identCol, s.identColGap]} width={col} />
          <Kv k="Northing" v={plainInt(utm.northing)} style={[s.identCol, s.identColGap]} width={col} />
          <Kv
            k={`Elevation (${unitOf(props?.elevation_unit)})`}
            v={grouped(props?.elevation)}
            style={s.identCol}
            width={col}
          />
        </View>
        <View style={[s.identRow, s.identRowGap]}>
          <Kv k="Longitude" v={fixed(coords?.[0], 5)} style={[s.identCol, s.identColGap]} width={col} />
          <Kv k="Latitude" v={fixed(coords?.[1], 5)} style={[s.identCol, s.identColGap]} width={col} />
          <View style={s.identCol} />
        </View>
        <View style={s.identRow}>
          <Kv
            k={`Well Depth (${unitOf(well.well_depth_unit)})`}
            v={fixed(well.well_depth)}
            style={[s.identCol, s.identColGap]}
            width={col}
          />
          <Kv
            k={`MP Height (${unitOf(well.measuring_point_height_unit)})`}
            v={fixed(well.measuring_point_height)}
            style={[s.identCol, s.identColGap]}
            width={col}
          />
          <View style={s.identCol} />
        </View>
      </View>
      {mapsQrDataUrl ? <Image src={mapsQrDataUrl} style={s.idqr} /> : null}
    </View>
  )
}
