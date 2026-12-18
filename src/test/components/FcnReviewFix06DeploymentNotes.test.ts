/**
 * BDMS-1634 Copilot review 6 (comment 4951605589): buildSensorDeploymentRows
 * overwrote deployment notes with sensor.notes, so a deployment-specific
 * `Downloaded ...` note never reached the equipment block in the field sheet.
 * The adapter now preserves the deployment's own notes as `deployment_notes`
 * while `notes` stays the on-screen sensor-notes column; buildFieldSheetModel
 * reads the deployment-notes field for the equipment block.
 */
import { describe, expect, it } from 'vitest'
import { buildFieldSheetModel } from '@/components/pdf/fieldCompilation/model/buildFieldSheetModel'
import {
  buildSensorDeploymentRows,
  type DeploymentLike,
  type SensorLike,
} from '@/utils/SensorDeploymentRows'

const sensor = (s: Partial<SensorLike> & { id: number }): SensorLike => ({
  name: 'SL-100',
  model: 'Diver-DI501',
  sensor_type: 'Levelogger',
  serial_no: 'SN-9',
  notes: 'Sensor note from API',
  ...s,
})

const deployment = (d: Partial<DeploymentLike>): DeploymentLike => ({
  id: 501,
  installation_date: '2026-01-02',
  removal_date: null,
  notes: 'Downloaded 2026-03-01 per Rob',
  sensor: sensor({ id: 7 }),
  ...d,
})

describe('buildSensorDeploymentRows · deployment notes preservation (BDMS-1634)', () => {
  it('keeps the deployment note in deployment_notes and sensor notes in notes', () => {
    const rows = buildSensorDeploymentRows([deployment({})], [sensor({ id: 7 })])
    expect(rows).toHaveLength(1)
    expect(rows[0].deployment_notes).toBe('Downloaded 2026-03-01 per Rob')
    // Existing sensor-notes column is untouched.
    expect(rows[0].notes).toBe('Sensor note from API')
  })

  it('trims the deployment note and falls back to "-" when blank or absent', () => {
    const rows = buildSensorDeploymentRows(
      [
        deployment({ id: 1, notes: '  Downloaded   per Rob  ' }),
        deployment({ id: 2, notes: '   ' }),
        deployment({ id: 3, notes: null }),
        deployment({ id: 4, notes: undefined }), // absent
      ],
      []
    )
    expect(rows[0].deployment_notes).toBe('Downloaded   per Rob')
    expect(rows[1].deployment_notes).toBe('-')
    expect(rows[2].deployment_notes).toBe('-')
    expect(rows[3].deployment_notes).toBe('-')
  })

  it('keeps the sensor-notes column and unattached-row behaviour unchanged', () => {
    const deployed = sensor({ id: 7, notes: 'Sensor note' })
    const undeployed = sensor({ id: 8, name: 'SL-200', notes: null })
    const rows = buildSensorDeploymentRows(
      [deployment({ sensor: deployed, notes: 'Deployed note' })],
      [deployed, undeployed]
    )
    const attached = rows.find((r) => !r.isUnattached)!
    const unattached = rows.find((r) => r.isUnattached)!
    expect(attached.notes).toBe('Sensor note')
    expect(attached.deployment_notes).toBe('Deployed note')
    // Unattached rows carry no deployment notes: both fall back to '-'.
    expect(unattached.deployment_notes).toBe('-')
    expect(unattached.notes).toBe('-')
  })
})

describe('buildFieldSheetModel · equipment block uses deployment notes (BDMS-1634)', () => {
  const well = {
    id: 7,
    name: 'WELL-0007',
    alternate_ids: [],
    current_location: { properties: {} },
    site_notes: [],
    notes: [],
  } as any

  const model = (rows: ReturnType<typeof buildSensorDeploymentRows>) =>
    buildFieldSheetModel({
      well,
      contacts: [],
      assets: [],
      observations: [],
      sensorDeployments: rows,
      sampleMethodsBySampleId: {},
      includeConfidentialContacts: true,
    })

  it('prints the deployment note, not the sensor note', () => {
    const m = model(
      buildSensorDeploymentRows([deployment({ notes: 'Downloaded 2026-03-01 per Rob' })], [])
    )
    expect(m.equipment).toHaveLength(1)
    expect(m.equipment[0].notes).toBe('Downloaded 2026-03-01 per Rob')
  })

  it('strips the "-" fallback so no dash reaches print when there is no deployment note', () => {
    const m = model(buildSensorDeploymentRows([deployment({ notes: null })], []))
    expect(m.equipment[0].notes).toBe('')
  })

  it('ignores a sensor-only note for the equipment block', () => {
    const rows = buildSensorDeploymentRows(
      [deployment({ notes: null, sensor: sensor({ id: 7, notes: 'Sensor note from API' }) })],
      []
    )
    expect(rows[0].notes).toBe('Sensor note from API') // column unchanged
    expect(model(rows).equipment[0].notes).toBe('')
  })

  it('excludes removed deployments and unattached sensors from equipment', () => {
    const rows = buildSensorDeploymentRows(
      [deployment({ id: 1, removal_date: '2026-05-05', notes: 'Removed note' })],
      [sensor({ id: 8, name: 'SL-200' })]
    )
    expect(model(rows).equipment).toHaveLength(0)
  })
})
