import { BaseRecord } from '@refinedev/core'
import type { IContact } from './IContact'
import type { IObservation } from './IObservation'
import type { IWell } from './IWell'
import type { IHydrographDatasource } from '@/interfaces/st2'
import type { SensorDeploymentRow } from '@/utils'

export type WellChipState = {
  query: string
  status: 'resolved' | 'error' | 'load_failed'
  wellId?: number
}

export type WellBundle = {
  well: IWell
  contacts: IContact[]
  assets: BaseRecord[]
  observations: readonly Partial<IObservation>[]
  sensorDeployments: SensorDeploymentRow[]
  sampleMethodsBySampleId: Record<number, string>
  sampleContactsBySampleId: Record<string, IContact | null>
  chartSeries?: IHydrographDatasource[]
  yearSpan?: string
  qrDataUrl?: string | null
  fieldStaffContact?: IContact
}
