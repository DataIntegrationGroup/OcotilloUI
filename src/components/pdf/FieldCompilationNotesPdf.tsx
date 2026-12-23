import type { BaseRecord } from '@refinedev/core'
import type { IContact, IObservation, IWell } from '@/interfaces/ocotillo'
import type { SensorDeploymentRow } from '@/utils/SensorDeploymentRows'
import { FieldSheetDocument } from './fieldCompilation/FieldSheetDocument'
import type { FieldSheetDocumentProps } from './fieldCompilation/FieldSheetDocument'

export const FieldCompilationNotesPdf = (props: FieldSheetDocumentProps) => (
  <FieldSheetDocument {...props} />
)
