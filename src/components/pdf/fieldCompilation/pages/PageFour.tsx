import { Page, Text, View } from '@react-pdf/renderer'
import { styles } from '../styles'

export const PageFour = ({ exportDate }: { exportDate: string }) => (
      <Page size="LETTER" style={styles.page}>
        <Text style={styles.pageDate}>{exportDate}</Text>
        <View style={styles.blankPageBody}>
          <Text style={styles.blankPageText}>
            This page is intentionally left blank
          </Text>
        </View>
      </Page>
)
