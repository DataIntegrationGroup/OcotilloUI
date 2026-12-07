/**
 * Page 2 of the Field Compilation Notes packet: the owner leave-behind (Your
 * Well, hydrograph, today's measurement, recent readings, contact footer with
 * the Weaver QR). Whether it prints is the caller's choice (`includeOwnerPage`).
 */

import { Image, Page, Path, Rect, Svg, Text, View } from '@react-pdf/renderer'
import type { IContact, IWell } from '@/interfaces/ocotillo'
import { buildWeaverLocationUrl } from '@/utils/wellPublicUrls'
import { READING_COLS } from '../model/columns'
import { emailOf, FCN_TEAM_EMAIL, fixed, mobileOf, oseOf, siteNameOf, text, unitOf } from '../model/format'
import type { FieldSheetModel } from '../model/types'
import { PdfTable as Tbl } from '../primitives/PdfTable'
import { ownerStyles } from '../styles/owner'
import { fcnStyles } from '../styles/sheet'
import { FCN_TOKENS, FONT, FONT_BOLD } from '../styles/tokens'

// Shared sheet keys plus the owner-only ones, under the one name the JSX uses.
const s = { ...fcnStyles, ...ownerStyles }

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

export const OwnerPage = ({
  well,
  model,
  hydrographImage,
  qrDataUrl,
  hotlinePhone,
  fieldStaffContact,
}: {
  well: IWell
  model: FieldSheetModel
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
  // 24-hour line: the caller's number, else the well's NM OSE contact phone
  // (buildFieldSheetModel.agencyPhone); with neither, the line is omitted.
  const hotline = hotlinePhone || model.agencyPhone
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
            {/* Mockup pass 7 drops the street address. The 24-hour line prints
                only with a real number (caller's, else the OSE contact's). */}
            {hotline ? (
              <Text style={s.askLine}>
                <Text style={s.k}>24-hour line</Text>
                {`  ${hotline}`}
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
