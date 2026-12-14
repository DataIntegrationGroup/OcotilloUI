import { Text, View } from '@react-pdf/renderer'
import { styles } from '../styles'

export const NoteSection = ({
  title,
  value,
}: {
  title: string
  value: string
}) => (
  <View style={styles.section}>
    <Text style={styles.sectionTitle}>{title}</Text>
    <Text style={styles.noteText}>{value}</Text>
  </View>
)
