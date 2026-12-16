import { Text, View } from '@react-pdf/renderer'
import { renderValue } from '../format'
import { styles } from '../styles'

export type TableColumn<T> = {
  key: keyof T | string
  label: string
  width: string
}

export const PdfTable = <T extends Record<string, unknown>>({
  title,
  columns,
  rows,
  compact = false,
}: {
  title: string
  columns: readonly TableColumn<T>[]
  rows: T[]
  compact?: boolean
}) => (
  <View style={styles.section}>
    <Text style={styles.sectionTitle}>{title}</Text>
    <View style={styles.table}>
      <View style={styles.tableHeader}>
        {columns.map((column) => (
          <Text
            key={column.label}
            style={[
              styles.cellHeader,
              ...(compact ? [styles.compactCellHeader] : []),
              { width: column.width },
            ]}
          >
            {column.label}
          </Text>
        ))}
      </View>
      {(rows.length > 0 ? rows : [Object.create(null) as T]).map((row, rowIndex, arr) => (
        <View
          key={rowIndex}
          style={[
            styles.tableRow,
            ...(rowIndex === arr.length - 1 ? [styles.tableRowLast] : []),
          ]}
        >
          {columns.map((column) => (
            <Text
              key={column.label}
              style={[
                styles.cell,
                ...(compact ? [styles.compactCell] : []),
                { width: column.width },
              ]}
            >
              {rows.length > 0
                ? renderValue(row[column.key as keyof T])
                : '-'}
            </Text>
          ))}
        </View>
      ))}
    </View>
  </View>
)
