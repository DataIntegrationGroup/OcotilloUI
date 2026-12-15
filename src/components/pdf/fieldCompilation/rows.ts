import type { IObservation } from '@/interfaces/ocotillo'
import { formatNumeric } from './format'
import { formatAppDate } from '@/utils'

export const lastMeasurementsRows = (
  observations: readonly Partial<IObservation>[],
  sampleMethodsBySampleId: Record<number, string>
) =>
  [...observations]
    .filter((observation) => observation.observation_datetime)
    .sort(
      (a, b) =>
        new Date(b.observation_datetime!).getTime() -
        new Date(a.observation_datetime!).getTime()
    )
    .slice(0, 2)
    .map((observation) => ({
      date: formatAppDate(observation.observation_datetime),
      dtw:
        observation.depth_to_water_bgs != null
          ? formatNumeric(observation.depth_to_water_bgs)
          : '-',
      mpHeight:
        observation.measuring_point_height != null
          ? formatNumeric(observation.measuring_point_height)
          : '-',
      method:
        (observation.sample_id != null
          ? sampleMethodsBySampleId[observation.sample_id]
          : null) ?? '-',
      status: observation.groundwater_level_reason ?? observation.level_status ?? '-',
    }))

export const manualMeasurementRows = (observations: readonly Partial<IObservation>[]) =>
  [...observations]
    .filter((observation) => observation.observation_datetime)
    .sort(
      (a, b) =>
        new Date(b.observation_datetime!).getTime() -
        new Date(a.observation_datetime!).getTime()
    )
    .slice(0, 20)
    .map((observation) => ({
      date: formatAppDate(observation.observation_datetime),
      dtw:
        observation.depth_to_water_bgs != null
          ? formatNumeric(observation.depth_to_water_bgs)
          : '-',
      mpHeight:
        observation.measuring_point_height != null
          ? formatNumeric(observation.measuring_point_height)
          : '-',
      status: observation.groundwater_level_reason ?? observation.level_status ?? '-',
    }))
