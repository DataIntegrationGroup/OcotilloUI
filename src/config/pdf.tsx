import { IPdfOptions } from '@/interfaces'

export const PDF_DEFAULT_VALUES: IPdfOptions = {
  includeHoleDepth: true,
  includeAquiferSystems: true,
  includeFormationCompletionCode: true,
  includeIsOpenAndSuitableForDataLogger: true,
  includeAquiferTypes: true,
  includeCasingDiameter: true,
  includeHydrograph: true,
  includeConstructionNotes: true,
  includeBlankPage: false,
  includeAssets: true,

  density: 'standard',
}
