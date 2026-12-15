import { useNotification } from '@refinedev/core'
import { DownloadIcon } from 'lucide-react'
import { useState } from 'react'
import {
  type ChemistryReportSections,
  downloadWaterMonitoringReport,
} from '@/components/pdf/chemistry'
import { Button } from '@/components/ui/button'
import type { DrinkingWaterStandards } from '@/constants/drinkingWaterStandards'
import type { ChemistryResult } from '@/hooks/useWaterMonitoringReportData'
import type { IContact, IWell } from '@/interfaces/ocotillo'
import type {
  ContinuousWaterLevelSummary,
  WaterLevelReading,
} from '@/utils/waterMonitoringReport'

export const WaterMonitoringReportDownloadButton = ({
  well,
  contacts,
  observations,
  standards,
  waterLevels,
  continuous,
  year,
  sections,
  disabled = false,
}: {
  well?: IWell
  contacts: readonly IContact[]
  observations: readonly ChemistryResult[]
  standards: DrinkingWaterStandards
  waterLevels?: readonly WaterLevelReading[]
  continuous?: ContinuousWaterLevelSummary | null
  year: number
  sections: ChemistryReportSections
  disabled?: boolean
}) => {
  const { open: notify } = useNotification()
  const [isGenerating, setIsGenerating] = useState(false)

  const handleDownload = async () => {
    if (!well) return

    try {
      setIsGenerating(true)
      const filename = await downloadWaterMonitoringReport({
        well,
        contacts,
        observations,
        standards,
        waterLevels,
        continuous,
        year,
        sections,
      })

      notify?.({
        message: 'Water Monitoring Report generated',
        type: 'success',
        description: filename,
      })
    } catch (error) {
      console.error(error)
      notify?.({
        message: 'Water Monitoring Report generation failed',
        type: 'error',
      })
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={disabled || !well || isGenerating}
      onClick={handleDownload}
    >
      <DownloadIcon />
      {isGenerating ? 'Generating…' : 'Download PDF'}
    </Button>
  )
}
