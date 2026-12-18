import { StyleSheet, View } from '@react-pdf/renderer'
import type { ViewProps } from '@react-pdf/renderer'
import type { ComponentProps } from 'react'
import type { Col } from '../model/columns'
import { CONTENT_WIDTH, RULE_WIDTH } from '../styles/layout'
import { fcnStyles as s } from '../styles/sheet'
import { FcnText } from './FcnText'
import { resolveTypography } from './fitText'

type PdfStyle = NonNullable<ComponentProps<typeof View>['style']>
type Row = Record<string, string>

const thNowrap = StyleSheet.create({ thNowrap: { whiteSpace: 'nowrap' } }).thNowrap

export const PdfTable = ({
  cols,
  rows,
  style,
  cellStyle,
  cellTextStyle,
}: {
  cols: Col[]
  rows: Row[]
  style?: PdfStyle
  cellStyle?: PdfStyle
  cellTextStyle?: PdfStyle
}) => {
  const fr = cols.reduce((sum, c) => sum + (c.flex ?? 1), 0)
  const tableInnerWidth = CONTENT_WIDTH - RULE_WIDTH
  const track = (c: Col): PdfStyle => ({
    width: `${((((c.flex ?? 1) / fr) * 100)).toFixed(4)}%`,
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    minWidth: 0,
  })
  const baseCellText = (c: Col): PdfStyle[] => {
    const out: PdfStyle[] = c.num ? [s.tdText, s.num] : [s.tdText]
    if (cellTextStyle) {
      out.push(...(Array.isArray(cellTextStyle) ? cellTextStyle : [cellTextStyle]))
    }
    return out
  }
  return (
    <View style={style ? [s.tbl, style].flat() : s.tbl}>
      <View style={s.tblRow}>
        {cols.map((c, i) => (
          <View
            key={c.key}
            style={(
              [
                ...(i === cols.length - 1 ? [s.th, s.thEnd] : [s.th]),
                ...(c.num ? [s.thNum] : []),
                track(c),
              ] as NonNullable<ViewProps['style']>
            )}
          >
            <FcnText style={[...(c.num ? [s.thText, s.thNumText] : [s.thText]), thNowrap]}>
              {c.label}
            </FcnText>
          </View>
        ))}
      </View>
      {rows.map((row, r) => (
        <View key={r} style={s.tblRow} wrap={false}>
          {cols.map((c) => {
            const cell: PdfStyle[] = cellStyle ? [s.td, cellStyle] : [s.td]
            const styles = baseCellText(c)
            const typography = resolveTypography(styles)
            const trackWidth = ((c.flex ?? 1) / fr) * tableInnerWidth
            const fit = c.lines
              ? {
                  width: trackWidth - 8 - RULE_WIDTH,
                  height: c.lines * typography.fontSize * typography.lineHeight,
                  lines: c.lines,
                }
              : undefined
            return (
              <View
                key={c.key}
                style={[...cell, track(c)] as NonNullable<ViewProps['style']>}
              >
                <FcnText style={styles as NonNullable<ViewProps['style']>} fit={fit}>
                  {row[c.key] ?? ''}
                </FcnText>
              </View>
            )
          })}
        </View>
      ))}
    </View>
  )
}
