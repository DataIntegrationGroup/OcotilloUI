import { Image, Page, Text, View } from '@react-pdf/renderer'
import type { BaseRecord } from '@refinedev/core'
import type { IContact, IWell } from '@/interfaces/ocotillo'
import type { SensorDeploymentRow } from '@/utils'
import { formatAppDate } from '@/utils'
import { formatContactPhones } from '../../fieldCompilationPhoneFormatter'
import {
  equipmentColumns,
  equipmentNoteColumns,
  lastMeasurementsColumns,
  siteNoteColumns,
} from '../columns'
import {
  contactAddress,
  contactEmail,
  equipmentNoteRows,
  formatNumeric,
  locationNotesText,
  notesToText,
  renderValue,
  siteNameFromAlternateIds,
} from '../format'
import { lastMeasurementsRows } from '../rows'
import { NoteSection } from '../primitives/NoteSection'
import { PdfTable } from '../primitives/PdfTable'
import { styles } from '../styles'

export const PageOne = ({
  exportDate,
  well,
  easting,
  northing,
  primaryContact,
  secondaryContact,
  measurements,
  sensorDeployments,
  siteNoteItems,
  imageAssets,
}: {
  exportDate: string
  well: IWell
  easting?: number
  northing?: number
  primaryContact?: IContact
  secondaryContact?: IContact
  measurements: ReturnType<typeof lastMeasurementsRows>
  sensorDeployments: SensorDeploymentRow[]
  siteNoteItems: Array<{ date: string; note: string }>
  imageAssets: BaseRecord[]
}) => (
      <Page size="LETTER" style={styles.page}>
        <Text style={styles.pageDate}>{exportDate}</Text>
        <View style={styles.header}>
          <Text style={styles.title}>Field Compilation Notes</Text>
        </View>
        <View style={styles.content}>
          <View style={styles.leftColumn}>
            <View style={styles.topGrid}>
              <View style={styles.topGridColumn}>
                <Text style={styles.line}>
                  <Text style={styles.label}>Point ID: </Text>
                  {renderValue(well.name)}
                </Text>
                <Text style={styles.line}>
                  <Text style={styles.label}>Site Name: </Text>
                  {siteNameFromAlternateIds(well)}
                </Text>
              </View>
              <View style={styles.topGridColumn}>
                <Text style={styles.line}>
                  <Text style={styles.label}>Easting: </Text>
                  {easting != null ? formatNumeric(easting, 0) : '-'}
                </Text>
                <Text style={styles.line}>
                  <Text style={styles.label}>Northing: </Text>
                  {northing != null ? formatNumeric(northing, 0) : '-'}
                </Text>
              </View>
            </View>

            <View style={styles.section}>
              <View style={styles.contactsRow}>
                <View style={styles.contactColumn}>
                  <Text style={styles.line}>
                    <Text style={styles.label}>Primary Contact: </Text>
                    {renderValue(primaryContact?.name)}
                  </Text>
                </View>
                <View style={styles.contactColumn}>
                  <Text style={styles.line}>
                    <Text style={styles.label}>Secondary Contact: </Text>
                    {renderValue(secondaryContact?.name)}
                  </Text>
                </View>
              </View>
              <View style={styles.contactsRow}>
                <View style={[styles.contactColumn, styles.contactDetails]}>
                  <Text style={styles.line}>{contactAddress(primaryContact)}</Text>
                  <Text style={styles.line}>
                    <Text style={styles.label}>Phone: </Text>
                    {formatContactPhones(primaryContact)}
                  </Text>
                  <Text style={styles.line}>
                    <Text style={styles.label}>Email: </Text>
                    {contactEmail(primaryContact)}
                  </Text>
                </View>
                <View style={[styles.contactColumn, styles.contactDetails]}>
                  <Text style={styles.line}>
                    {contactAddress(secondaryContact)}
                  </Text>
                  <Text style={styles.line}>
                    <Text style={styles.label}>Phone: </Text>
                    {formatContactPhones(secondaryContact)}
                  </Text>
                  <Text style={styles.line}>
                    <Text style={styles.label}>Email: </Text>
                    {contactEmail(secondaryContact)}
                  </Text>
                </View>
              </View>
            </View>

            <NoteSection title="Location Notes" value={locationNotesText(well)} />
            <NoteSection
              title="Measurement Notes"
              value={notesToText(well.measuring_notes ?? [])}
            />
            <NoteSection
              title="Measuring Point Description"
              value={well.measuring_point_description?.trim() || '-'}
            />

            <View style={styles.section}>
              <View style={styles.metricRow}>
                <View style={styles.metricCell}>
                  <Text style={styles.line}>
                    <Text style={styles.label}>MP Height: </Text>
                    {well.measuring_point_height != null
                      ? `${formatNumeric(well.measuring_point_height)} ${well.measuring_point_height_unit ?? ''}`.trim()
                      : '-'}
                  </Text>
                </View>
                <View style={styles.metricCell}>
                  <Text style={styles.line}>
                    <Text style={styles.label}>Well Depth: </Text>
                    {well.well_depth != null
                      ? `${formatNumeric(well.well_depth)} ${well.well_depth_unit ?? ''}`.trim()
                      : '-'}
                  </Text>
                </View>
              </View>
            </View>

            <PdfTable
              title="Last Measurements"
              columns={lastMeasurementsColumns}
              rows={measurements}
              compact
            />
            <PdfTable
              title="Equipment"
              columns={equipmentColumns}
              rows={sensorDeployments
                .slice()
                .sort((a, b) => {
                  const aTime = a.datetime_installed
                    ? new Date(a.datetime_installed).getTime()
                    : 0
                  const bTime = b.datetime_installed
                    ? new Date(b.datetime_installed).getTime()
                    : 0
                  return bTime - aTime
                })
                .slice(0, 2)
                .map((row) => ({
                  sensor_type: row.sensor_type,
                  sensor_model: row.sensor_model,
                  serial_no: row.serial_no,
                  hanging_cable_length:
                    row.hanging_cable_length != null
                      ? String(row.hanging_cable_length)
                      : '-',
                  recording_interval_display: row.recording_interval_display ?? '-',
                  datetime_installed: formatAppDate(row.datetime_installed),
                }))}
              compact
            />
            <PdfTable
              title="Equipment Notes"
              columns={equipmentNoteColumns}
              rows={equipmentNoteRows(sensorDeployments)}
              compact
            />
            <PdfTable
              title="Site Notes"
              columns={siteNoteColumns}
              rows={siteNoteItems}
              compact
            />
          </View>

          <View style={styles.rightColumn}>
            {imageAssets.length > 0 ? (
              imageAssets.map((asset: any) => (
                <View
                  key={asset.id ?? asset.signed_url}
                  style={styles.imageNoteRow}
                >
                  <View style={styles.imageWrap}>
                    <Image src={asset.signed_url} style={styles.image} />
                    <Text style={styles.imageLabel}>
                      {asset.label || asset.name || ''}
                    </Text>
                  </View>
                  <View style={styles.notePad}>
                    {Array.from({ length: 8 }).map((_, index) => (
                      <View key={index} style={styles.notePadLine} />
                    ))}
                  </View>
                </View>
              ))
            ) : (
              <Text style={styles.emptyImageState}>No site images available.</Text>
            )}
          </View>
        </View>
      </Page>
)
