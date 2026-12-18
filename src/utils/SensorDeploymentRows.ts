export interface SensorLike {
  id: number
  name?: string | null
  model?: string | null
  notes?: string | null
  sensor_type?: string | null
  serial_no?: string | null
  thing_id?: string | number | null
  release_status?: string | null
}

export interface DeploymentLike {
  id: number | string
  sensor?: SensorLike | null
  thing_id?: string | number | null
  installation_date?: string | null
  removal_date?: string | null
  hanging_cable_length?: number | null
  recording_interval?: number | string | null
  recording_interval_units?: string | null
  release_status?: string | null
  notes?: string | null
  /** Water-level acoustic settings (BDMS-1583); absent until the API returns them. */
  nma_WI_MinSoundDepth?: number | null
  nma_WI_StartFrequency?: number | null
  nma_WI_EndFrequency?: number | null
  nma_WI_Magnitude?: number | null
  /** The API may serialise the bit as 1/0 or '1'/'0'. */
  nma_WI_MicGain?: boolean | number | string | null
  /** Read and carried, never printed (no unit is known). */
  nma_WI_Duration?: number | null
}

interface DeploymentRow extends DeploymentLike {
  isUnattached?: boolean
}

export type SensorDeploymentRow = DeploymentLike & {
  // row identity / classification
  isUnattached?: boolean

  // The deployment's own notes (BDMS-1634); `notes` stays the sensor-notes
  // column for the on-screen grid.
  deployment_notes: string

  // convenient flattened fields for tables/PDF
  sensor_id: number | null
  sensor_name: string
  sensor_type: string
  sensor_model: string
  serial_no: string

  datetime_installed: string | null
  datetime_removed: string | null

  recording_interval_display: string | null

  // Flattened water-level acoustic settings (null when the source has none).
  nma_WI_MinSoundDepth: number | null
  nma_WI_StartFrequency: number | null
  nma_WI_EndFrequency: number | null
  nma_WI_Magnitude: number | null
  nma_WI_MicGain: boolean | number | string | null
  nma_WI_Duration: number | null
}

export function buildSensorDeploymentRows(
  deployments: readonly DeploymentLike[],
  sensors: readonly SensorLike[]
): SensorDeploymentRow[] {
  const deployedSensorIds = new Set<number>(
    deployments
      .map((d) => d.sensor?.id)
      .filter((id): id is number => typeof id === 'number')
  )

  const unattachedRows: DeploymentRow[] = sensors
    .filter((s) => !deployedSensorIds.has(s.id))
    .map((s): DeploymentRow => ({
      id: `sensor-${s.id}`,
      sensor: s,
      thing_id: s.thing_id ?? null,
      installation_date: null as string | null,
      removal_date: null as string | null,
      release_status: s.release_status ?? null,
      notes: null as string | null,
      hanging_cable_length: null as number | null,
      recording_interval: null as number | string | null,
      recording_interval_units: null as string | null,
      isUnattached: true,
    }))

  const allRows: DeploymentRow[] = [...deployments, ...unattachedRows]

  return allRows.map((r) => ({
    ...r,
    sensor_id: r.sensor?.id ?? null,
    sensor_name:
      r.sensor?.name?.trim() || (r.isUnattached ? '(unattached)' : '-'),
    sensor_model: r.sensor?.model?.trim() || '-',
    sensor_type: r.sensor?.sensor_type?.trim() || '-',
    serial_no: r.sensor?.serial_no?.trim() || '-',
    datetime_installed: r.installation_date ?? null,
    datetime_removed: r.removal_date ?? null,
    recording_interval_display:
      r.recording_interval != null
        ? `${r.recording_interval} ${r.recording_interval_units ?? ''}`.trim()
        : null,
    notes: r?.sensor?.notes?.trim() || '-',
    deployment_notes: r.notes?.trim() || '-',
    // Settings pass through untouched (null when absent); the '-' fill above
    // stays exactly as the on-screen grid expects.
    nma_WI_MinSoundDepth: r.nma_WI_MinSoundDepth ?? null,
    nma_WI_StartFrequency: r.nma_WI_StartFrequency ?? null,
    nma_WI_EndFrequency: r.nma_WI_EndFrequency ?? null,
    nma_WI_Magnitude: r.nma_WI_Magnitude ?? null,
    nma_WI_MicGain: r.nma_WI_MicGain ?? null,
    nma_WI_Duration: r.nma_WI_Duration ?? null,
  }))
}
