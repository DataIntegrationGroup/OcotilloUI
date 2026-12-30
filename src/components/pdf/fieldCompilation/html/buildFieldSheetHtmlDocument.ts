import type { BaseRecord } from '@refinedev/core'
import type { IContact, IObservation, IWell } from '@/interfaces/ocotillo'
import type { SensorDeploymentRow } from '@/utils/SensorDeploymentRows'
import type { IHydrographDatasource } from '@/interfaces/st2'
import { buildFieldSheetModel } from '../model/buildFieldSheetModel'
import { buildWeaverLocationUrl } from '@/utils/wellPublicUrls'
import { pagesFor } from '../FieldSheetDocument'
import { fieldSheetPageHtml, ownerPageHtml, buildSheetHtml } from './fcnHtmlOutput'
import { fieldSheetHydrographInlineSvg } from './hydrograph'

export type FieldSheetHtmlArgs = {
  well: IWell
  contacts: IContact[]
  assets: BaseRecord[]
  observations: readonly Partial<Omit<IObservation, 'created_at'>>[]
  sensorDeployments?: SensorDeploymentRow[]
  sampleMethodsBySampleId?: Record<number, string>
  sampleContactsBySampleId?: Record<string, IContact | null | undefined>
  includeConfidentialContacts?: boolean
  standalone?: boolean
  includeOwnerPage?: boolean
  qrDataUrl?: string | null
  mapsQrDataUrl?: string | null
  fieldStaffContact?: IContact
  yearSpan?: string
  printedAt?: Date
  chartSeries?: IHydrographDatasource[]
  title?: string
}

export const buildFieldSheetHtmlDocument = (args: FieldSheetHtmlArgs): string => {
  const model = buildFieldSheetModel({
    well: args.well,
    contacts: args.contacts,
    assets: args.assets as never,
    observations: args.observations as never,
    sensorDeployments: args.sensorDeployments ?? [],
    sampleMethodsBySampleId: args.sampleMethodsBySampleId ?? {},
    sampleContactsBySampleId: args.sampleContactsBySampleId,
    includeConfidentialContacts: args.includeConfidentialContacts === true,
    fieldStaffContact: args.fieldStaffContact,
    yearSpan: args.yearSpan,
    printedAt: args.printedAt,
  })

  const visitYear = (args.printedAt ?? new Date()).getFullYear()
  const hydrographSvg = fieldSheetHydrographInlineSvg(args.chartSeries ?? [], visitYear)

  const pages: string[] = []
  for (const page of pagesFor({
    standalone: args.standalone,
    includeOwnerPage: args.includeOwnerPage,
  })) {
    pages.push(
      page === 'field-sheet'
        ? fieldSheetPageHtml({ well: args.well, model, mapsQrDataUrl: args.mapsQrDataUrl })
        : ownerPageHtml({
            well: args.well,
            model,
            hydrographSvg,
            qrDataUrl: args.qrDataUrl ?? undefined,
            weaverUrl: buildWeaverLocationUrl(args.well.name),
          })
    )
  }

  return buildSheetHtml({ pages, title: args.title })
}

export const buildFieldSheetHtmlDocuments = (argsList: FieldSheetHtmlArgs[]): string => {
  const pages: string[] = []
  for (const args of argsList) {
    const model = buildFieldSheetModel({
      well: args.well,
      contacts: args.contacts,
      assets: args.assets as never,
      observations: args.observations as never,
      sensorDeployments: args.sensorDeployments ?? [],
      sampleMethodsBySampleId: args.sampleMethodsBySampleId ?? {},
      sampleContactsBySampleId: args.sampleContactsBySampleId,
      includeConfidentialContacts: args.includeConfidentialContacts === true,
      fieldStaffContact: args.fieldStaffContact,
      yearSpan: args.yearSpan,
      printedAt: args.printedAt,
    })
    const visitYear = (args.printedAt ?? new Date()).getFullYear()
    const hydrographSvg = fieldSheetHydrographInlineSvg(args.chartSeries ?? [], visitYear)
    for (const page of pagesFor({
      standalone: args.standalone,
      includeOwnerPage: args.includeOwnerPage,
    })) {
      pages.push(
        page === 'field-sheet'
          ? fieldSheetPageHtml({ well: args.well, model, mapsQrDataUrl: args.mapsQrDataUrl })
          : ownerPageHtml({
              well: args.well,
              model,
              hydrographSvg,
              qrDataUrl: args.qrDataUrl ?? undefined,
              weaverUrl: buildWeaverLocationUrl(args.well.name),
            })
      )
    }
  }
  return buildSheetHtml({
    pages,
    title: argsList.find((args) => args.title)?.title,
  })
}
