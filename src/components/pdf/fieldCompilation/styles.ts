import { StyleSheet } from '@react-pdf/renderer'

export const styles = StyleSheet.create({
  page: {
    paddingTop: 16,
    paddingBottom: 16,
    paddingHorizontal: 20,
    backgroundColor: '#ffffff',
    fontSize: 9,
    color: '#111827',
  },
  pageDate: {
    position: 'absolute',
    top: 16,
    right: 20,
    fontSize: 9,
    color: '#111827',
  },
  header: {
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#d1d5db',
    paddingBottom: 6,
  },
  title: {
    fontSize: 15,
    fontWeight: 700,
    textAlign: 'center',
  },
  headerDate: {
    fontSize: 9,
    textAlign: 'right',
    marginTop: 3,
  },
  content: {
    flexDirection: 'row',
    gap: 10,
  },
  leftColumn: {
    width: '57%',
    paddingRight: 2,
  },
  rightColumn: {
    width: '43%',
  },
  section: {
    marginBottom: 7,
  },
  topGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 7,
  },
  topGridColumn: {
    flex: 1,
  },
  line: {
    marginBottom: 1,
  },
  label: {
    fontWeight: 700,
  },
  contactsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 3,
  },
  contactColumn: {
    flex: 1,
  },
  contactDetails: {
    marginTop: 3,
  },
  sectionTitle: {
    fontSize: 9,
    fontWeight: 700,
    marginBottom: 2,
  },
  noteText: {
    lineHeight: 1.15,
  },
  metricRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  metricCell: {
    flex: 1,
  },
  table: {
    borderWidth: 1,
    borderColor: '#d1d5db',
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#f3f4f6',
    borderBottomWidth: 1,
    borderBottomColor: '#d1d5db',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  tableRowLast: {
    borderBottomWidth: 0,
  },
  cell: {
    paddingVertical: 3,
    paddingHorizontal: 3,
    fontSize: 9,
    lineHeight: 1.1,
  },
  cellHeader: {
    fontWeight: 700,
    fontSize: 9,
    paddingVertical: 3,
    paddingHorizontal: 3,
  },
  compactCell: {
    fontSize: 7.5,
    lineHeight: 1.05,
    paddingVertical: 2,
    paddingHorizontal: 2,
  },
  compactCellHeader: {
    fontSize: 7.5,
    paddingVertical: 2,
    paddingHorizontal: 2,
  },
  imageNoteRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 8,
    alignItems: 'stretch',
  },
  imageWrap: {
    width: '50%',
  },
  image: {
    width: '100%',
    height: 140,
    objectFit: 'cover',
    borderWidth: 1,
    borderColor: '#d1d5db',
  },
  imageLabel: {
    marginTop: 2,
    fontSize: 7,
    color: '#4b5563',
  },
  notePad: {
    width: '50%',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
  },
  notePadLine: {
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
    height: 16,
  },
  emptyImageState: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#d1d5db',
    padding: 12,
    textAlign: 'center',
    color: '#6b7280',
    fontSize: 9,
  },
  pageTitle: {
    fontSize: 12,
    fontWeight: 700,
    marginBottom: 6,
  },
  hydrographImage: {
    width: '100%',
    height: 250,
    objectFit: 'contain',
    marginBottom: 8,
    maxWidth: '100%',
  },
  hydrographEmptyState: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#d1d5db',
    padding: 16,
    textAlign: 'center',
    color: '#6b7280',
    marginBottom: 12,
  },
  cutMethodBox: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    padding: 10,
    marginBottom: 12,
  },
  cutMethodEquation: {
    fontSize: 11,
    fontWeight: 700,
    marginBottom: 8,
  },
  cutMethodHint: {
    fontSize: 8,
    color: '#4b5563',
    marginBottom: 8,
    lineHeight: 1.2,
  },
  cutMethodRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 8,
  },
  cutMethodField: {
    flex: 1,
  },
  cutMethodLabel: {
    fontSize: 8,
    fontWeight: 700,
    marginBottom: 3,
  },
  fillLine: {
    borderBottomWidth: 1,
    borderBottomColor: '#6b7280',
    height: 16,
  },
  cutMethodTable: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginTop: 4,
  },
  cutMethodTableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  cutMethodTableRowLast: {
    borderBottomWidth: 0,
  },
  cutMethodTableLabelCell: {
    width: '22%',
    paddingVertical: 6,
    paddingHorizontal: 6,
    fontSize: 8,
    fontWeight: 700,
    borderRightWidth: 1,
    borderRightColor: '#e5e7eb',
  },
  cutMethodTableValueCell: {
    width: '15.6%',
    paddingTop: 4,
    paddingHorizontal: 4,
    paddingBottom: 0,
    borderRightWidth: 1,
    borderRightColor: '#e5e7eb',
  },
  cutMethodTableValueCellLast: {
    borderRightWidth: 0,
  },
  cutMethodTableHeaderCell: {
    width: '15.6%',
    paddingVertical: 5,
    paddingHorizontal: 4,
    fontSize: 8,
    fontWeight: 700,
    textAlign: 'center',
    borderRightWidth: 1,
    borderRightColor: '#e5e7eb',
  },
  notesPad: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    paddingTop: 2,
  },
  notesPadLine: {
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
    height: 20,
  },
  blankPageBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blankPageText: {
    fontSize: 12,
    color: '#111827',
    textAlign: 'center',
  },
})
