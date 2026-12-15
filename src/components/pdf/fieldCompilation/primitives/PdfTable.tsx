import { StyleSheet, Text, View } from '@react-pdf/renderer'
import type { ViewProps } from '@react-pdf/renderer'
import type { ComponentProps } from 'react'
import type { Col } from '../model/columns'
import { fcnStyles as s } from '../styles/sheet'

type PdfStyle = NonNullable<ComponentProps<typeof View>['style']>
type Row = Record<string, string>

// Mockup: every table header is `white-space: nowrap`. Through StyleSheet so
// the registered style type carries it (the inline Text prop union does not).
const thNowrap = StyleSheet.create({ thNowrap: { whiteSpace: 'nowrap' } }).thNowrap

/** The sheet's table primitive: navy header row, ruled body, fr-width tracks. */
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
  /** Body-cell overrides for one table (page 1 `.tbl.lm`); header untouched. */
  cellStyle?: PdfStyle
  cellTextStyle?: PdfStyle
}) => {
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
  const text = (c: Col) => (c.num ? [s.tdText, s.num] : s.tdText)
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
          <Text style={[...(c.num ? [s.thText, s.thNumText] : [s.thText]), thNowrap]}>{c.label}</Text>
        </View>
      ))}
    </View>
    {rows.map((row, r) => (
      <View key={r} style={s.tblRow} wrap={false}>
        {cols.map((c) => {
          const cell: PdfStyle[] = cellStyle ? [s.td, cellStyle] : [s.td]
          return (
            <View
              key={c.key}
              style={[...cell, track(c)] as NonNullable<ViewProps['style']>}
            >
              <Text style={cellTextStyle ? [text(c), cellTextStyle].flat() : text(c)}>
                {row[c.key] ?? ''}
              </Text>
            </View>
          )
        })}
      </View>
    ))}
    </View>
  )
}
