import { Image, Page, Path, Rect, Svg, Text, View } from '@react-pdf/renderer'
import type { IWell } from '@/interfaces/ocotillo'
import { buildWeaverLocationUrl } from '@/utils/wellPublicUrls'
import { parseHydrographSvgDocument } from '../hydrographSvg'
import { READING_COLS } from '../model/columns'
import { fixed, oseOf, siteNameOf, sourceUnitOf, text, unitOf } from '../model/format'
import type { FieldSheetModel } from '../model/types'
import { PdfTable as Tbl } from '../primitives/PdfTable'
import { ownerStyles as s } from '../styles/owner'
import { fcnStyles } from '../styles/sheet'
import { FCN_TOKENS, FONT, FONT_BOLD } from '../styles/tokens'

const Logo = () => (
  <Svg width={80} height={50} viewBox="0 0 80 50">
    <Rect width={80} height={50} rx={3} fill="#1b4f72" />
    <Path d="M8 32 L19 15 L25 24 L31 17 L42 32 Z" fill="#8fb8d4" />
    <Path d="M8 36 q4.5 -3 9 0 t9 0 t9 0 t9 0" fill="none" stroke="#fff" strokeWidth={1.6} />
    <Text x={47} y={22} fill="#fff" style={{ fontSize: 7.5, ...FONT_BOLD }}>NMBG</Text>
    <Text x={47} y={31} fill="#cfe0ec" style={{ fontSize: 5.2, fontFamily: FONT }}>Geology &amp;</Text>
    <Text x={47} y={38} fill="#cfe0ec" style={{ fontSize: 5.2, fontFamily: FONT }}>Mineral Res.</Text>
  </Svg>
)

const InfoKv = ({ k, v, flex }: { k: string; v: string; flex: number }) => (
  <View style={[s.fnInfoKv, { flex }]}>
    <Text style={s.fnInfoK}>{k}</Text>
    <Text style={s.fnInfoV}>{v}</Text>
  </View>
)

export const OwnerPage = ({
  well,
  model,
  hydrographImage,
  qrDataUrl,
}: {
  well: IWell
  model: FieldSheetModel
  hydrographImage?: string | null
  qrDataUrl?: string | null
}) => {
  const siteName = siteNameOf(well)
  const depth = fixed(well.well_depth)
  const mpHeight = fixed(well.measuring_point_height)
  const missingUnits = [
    ...(depth !== '' && sourceUnitOf(well.well_depth_unit) === null ? ['well_depth_unit'] : []),
    ...(mpHeight !== '' && sourceUnitOf(well.measuring_point_height_unit) === null
      ? ['measuring_point_height_unit']
      : []),
  ]
  if (missingUnits.length > 0) {
    console.warn(
      `[OwnerPage] Well ${well.id} (${text(well.name)}${siteName ? ` / ${siteName}` : ''}) is missing ${missingUnits.join(' and ')}; defaulting units to ft.`
    )
  }
  const staffName = model.fieldStaff?.name ?? ''
  const weaverUrl = buildWeaverLocationUrl(well.name)
  const hydSvg = hydrographImage?.startsWith('data:image/svg')
    ? parseHydrographSvgDocument(hydrographImage)
    : null
  return (
    <Page size="LETTER" style={s.p2Page}>
      <View style={s.hdr2} wrap={false}>
        <Logo />
        <View style={{ flex: 1 }}>
          <Text style={s.hdr2Title}>{`Your Well: ${siteName || text(well.name)}`}</Text>
          <Text style={s.hdr2Sub}>Healy Collaborative Groundwater Monitoring Network</Text>
        </View>
      </View>

      <View style={s.fnInfo} wrap={false}>
        <View style={s.fnInfoRow}>
          <InfoKv k="Site Name" v={siteName} flex={1.05} />
          <InfoKv k="Well Depth" v={depth ? `${depth} ${unitOf(well.well_depth_unit)}` : ''} flex={0.975} />
          <InfoKv k="MP Height" v={mpHeight ? `${mpHeight} ${unitOf(well.measuring_point_height_unit)}` : ''} flex={0.975} />
        </View>
        <View style={s.fnInfoRow}>
          <InfoKv k="Point ID" v={text(well.name)} flex={1.05} />
          <InfoKv k="OSEPOD ID" v={oseOf(well)} flex={0.975} />
          <View style={{ flex: 0.975 }} />
        </View>
      </View>

      <View style={s.hydbox} wrap={false}>
        <View style={s.hydHead}>
          <Text style={s.hydTitle}>{model.yearSpan ? `Depth to Water \u00b7 ${model.yearSpan}` : 'Depth to Water'}</Text>
        </View>
        {hydSvg ? (
          <Svg viewBox={hydSvg.viewBox} style={s.hydImage}>
            {hydSvg.elements}
          </Svg>
        ) : hydrographImage && !hydrographImage.startsWith('data:image/svg') ? (
          <Image src={hydrographImage} style={s.hydImage} />
        ) : (
          <View style={s.hydEmpty} />
        )}
      </View>

      <View style={s.tm} wrap={false}>
        <View style={s.tmHead}>
          <Text style={s.tmTitle}>Today's Measurement</Text>
          {model.lastRecorded ? <Text style={s.tmPrev}>{model.lastRecorded}</Text> : null}
        </View>
        <Text style={s.tmSub}>Your water level measured on this visit:</Text>
        <View style={s.tmLine}>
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
      />
      <Text style={s.tblNote}>
        Each date is one visit by a hydrographer. When the dots are far apart, no one measured your well in between.
      </Text>

      <View style={s.foot} wrap={false}>
        <View style={s.footR1}>
          <View style={s.qrblk}>
            <Text style={s.qrLead}>See your well data online</Text>
            {qrDataUrl ? <Image src={qrDataUrl} style={s.qrImage} /> : null}
            {weaverUrl ? (
              <Text style={s.qrUrl}>{weaverUrl.replace(/^https?:\/\//, '')}</Text>
            ) : null}
          </View>
          <View style={s.ask}>
            <Text style={s.askQ}>For questions?</Text>
            <Text style={s.askLine}>New Mexico Bureau of Geology &amp; Mineral Resources</Text>
            {staffName ? (
              <Text style={s.askLine}>
                <Text style={fcnStyles.k}>Measured by </Text>
                {staffName}
              </Text>
            ) : null}
          </View>
        </View>
        <Text style={s.emailLine}>For questions email us at nmbg-waterlevels@nmt.edu</Text>
      </View>
    </Page>
  )
}
