import { View } from '@react-pdf/renderer'
import type { EquipmentItem } from '../model/types'
import { EQ_LINE_GAP, EQ_MAIN_WIDTH, EQ_NAME_WIDTH } from '../styles/layout'
import { fcnStyles as s } from '../styles/sheet'
import { FcnText } from './FcnText'
import { fitUniformScale, resolveTypography } from './fitText'
import type { FitLine, FitLineItem, FitRun } from './fitText'
import { Band } from './IdentGrid'

const EQ_FACT_GAP = 8
const EQ_SET_GAP = 6.5
const EQ_PAIR_GAP = 2.5
const EQ_LINE_HEIGHT = 1.25

const makeRun = (
  text: string,
  type: ReturnType<typeof resolveTypography>,
): FitRun => ({
  text,
  fontFamily: type.fontFamily,
  fontWeight: type.fontWeight,
  fontSize: type.fontSize,
  letterSpacing: type.letterSpacing,
  textTransform: type.textTransform,
})

const pairItem = (
  k: string,
  v: string,
  labelType: ReturnType<typeof resolveTypography>,
  valueType: ReturnType<typeof resolveTypography>,
): FitLineItem => ({
  runs: [makeRun(k, labelType), makeRun(v, valueType)],
  gap: EQ_PAIR_GAP,
})

const noteItem = (
  notes: string,
  type: ReturnType<typeof resolveTypography>,
): FitLineItem => ({ runs: [makeRun(notes, type)] })

const lineHeightOf = (line: FitLine): number =>
  Math.max(
    ...line.items.flatMap((item) => item.runs.map((run) => run.fontSize)),
  ) * (line.lineHeight ?? 1.25)

export const EquipmentBlock = ({ items }: { items: EquipmentItem[] }) => {
  if (items.length === 0) return null
  const factLabelType = resolveTypography([s.eqLine, s.eqLabel])
  const factValueType = resolveTypography([s.eqLine, s.eqValue])
  const factNoteType = resolveTypography([s.eqLine, s.eqNote])
  const setLabelType = resolveTypography([s.eqLine, s.eqSet, s.eqLabel])
  const setValueType = resolveTypography([s.eqLine, s.eqSet, s.eqValue])
  const setNoteType = resolveTypography([s.eqLine, s.eqSet, s.eqNote])
  const nameType = resolveTypography(s.eqName)

  return (
    <View style={[s.sect, s.ieBlock]} wrap={false}>
      <Band>Installed Equipment</Band>
      <View style={s.eq}>
        {items.map((item, i) => {
          const hasSettings = item.settings.length > 0
          const noteOnSettings = hasSettings && Boolean(item.notes)
          const factItems: FitLineItem[] = item.facts.map(([k, v]) =>
            pairItem(k, v, factLabelType, factValueType),
          )
          if (!noteOnSettings && item.notes) {
            factItems.push(noteItem(item.notes, factNoteType))
          }
          const lines: FitLine[] = [
            { items: factItems, gap: EQ_FACT_GAP, lineHeight: EQ_LINE_HEIGHT },
          ]
          if (hasSettings) {
            lines.push({
              items: item.settings.map(([k, v]) => pairItem(k, v, setLabelType, setValueType)),
              gap: EQ_SET_GAP,
              lineHeight: EQ_LINE_HEIGHT,
            })
            if (noteOnSettings) {
              lines.push({
                items: [noteItem(item.notes, setNoteType)],
                gap: EQ_SET_GAP,
                lineHeight: EQ_LINE_HEIGHT,
              })
            }
          }
          const filled = lines.filter((line) => line.items.length > 0)
          if (filled.length === 0) {
            return (
              <View key={i} style={s.eqItem} wrap={false}>
                <FcnText
                  style={s.eqName}
                  fit={{
                    width: EQ_NAME_WIDTH,
                    height: nameType.fontSize * nameType.lineHeight,
                    lines: 1,
                  }}
                >
                  {item.name}
                </FcnText>
              </View>
            )
          }
          const height = filled.reduce(
            (sum, line, index) => sum + lineHeightOf(line) + (index > 0 ? EQ_LINE_GAP : 0),
            0,
          )
          const scale = fitUniformScale({
            lines: filled,
            width: EQ_MAIN_WIDTH,
            height,
            lineGap: EQ_LINE_GAP,
          })
          return (
            <View key={i} style={s.eqItem} wrap={false}>
              <FcnText
                style={s.eqName}
                fit={{
                  width: EQ_NAME_WIDTH,
                  height: nameType.fontSize * nameType.lineHeight,
                  lines: 1,
                }}
              >
                {item.name}
              </FcnText>
              <View style={s.eqMain}>
                <View style={s.eqLine} wrap={false}>
                  {item.facts.map(([k, v], j) => (
                    <View key={j} style={s.eqPair}>
                      <FcnText style={[s.eqLine, s.eqLabel]} scale={scale}>
                        {k}
                      </FcnText>
                      <FcnText style={[s.eqLine, s.eqValue]} scale={scale}>
                        {v}
                      </FcnText>
                    </View>
                  ))}
                  {!noteOnSettings && item.notes ? (
                    <FcnText style={[s.eqLine, s.eqNote]} scale={scale}>
                      {item.notes}
                    </FcnText>
                  ) : null}
                </View>
                {hasSettings ? (
                  <View style={[s.eqLine, s.eqSet]} wrap={false}>
                    {item.settings.map(([k, v], j) => (
                      <View key={j} style={s.eqPair}>
                        <FcnText style={[s.eqLine, s.eqSet, s.eqLabel]} scale={scale}>
                          {k}
                        </FcnText>
                        <FcnText style={[s.eqLine, s.eqSet, s.eqValue]} scale={scale}>
                          {v}
                        </FcnText>
                      </View>
                    ))}
                  </View>
                ) : null}
                {noteOnSettings ? (
                  <View style={[s.eqLine, s.eqSet]} wrap={false}>
                    <FcnText style={[s.eqLine, s.eqSet, s.eqNote, s.eqNoteRight]} scale={scale}>
                      {item.notes}
                    </FcnText>
                  </View>
                ) : null}
              </View>
            </View>
          )
        })}
      </View>
    </View>
  )
}
