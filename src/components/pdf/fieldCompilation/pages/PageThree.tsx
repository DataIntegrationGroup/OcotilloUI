import { Image, Page, Text, View } from '@react-pdf/renderer'
import type { IWell } from '@/interfaces/ocotillo'
import { manualMeasurementColumns } from '../columns'
import { PdfTable } from '../primitives/PdfTable'
import { manualMeasurementRows } from '../rows'
import { styles } from '../styles'

export const PageThree = ({
  exportDate,
  well,
  hydrographImage,
  manualMeasurements,
}: {
  exportDate: string
  well: IWell
  hydrographImage?: string | null
  manualMeasurements: ReturnType<typeof manualMeasurementRows>
}) => (
      <Page size="LETTER" style={styles.page}>
        <Text style={styles.pageDate}>{exportDate}</Text>
        <Text style={styles.pageTitle}>
          Hydrograph and Manual Measurements: {well.name}
        </Text>
        {hydrographImage ? (
          <Image src={hydrographImage} style={styles.hydrographImage} />
        ) : (
          <Text style={styles.hydrographEmptyState}>
            Hydrograph unavailable for this well.
          </Text>
        )}
        <PdfTable
          title="Manual Measurements"
          columns={manualMeasurementColumns}
          rows={manualMeasurements}
        />
      </Page>
)
