import { Font } from '@react-pdf/renderer'
import { setPdfFontMetrics } from './fieldCompilation/primitives/fitText'

export const PDF_FONT = 'Public Sans'
export const PDF_FONT_HEADING = 'Outfit'
export const PDF_FONT_TABULAR = 'Public Sans Tabular'

export const PDF_FONT_BOLD = { fontFamily: PDF_FONT, fontWeight: 700 } as const
export const PDF_FONT_HEADING_BOLD = {
  fontFamily: PDF_FONT_HEADING,
  fontWeight: 700,
} as const
export const PDF_FONT_HEADING_EXTRABOLD = {
  fontFamily: PDF_FONT_HEADING,
  fontWeight: 800,
} as const
export const PDF_FONT_TABULAR_REGULAR = {
  fontFamily: PDF_FONT_TABULAR,
  fontWeight: 400,
} as const
export const PDF_FONT_TABULAR_BOLD = {
  fontFamily: PDF_FONT_TABULAR,
  fontWeight: 700,
} as const

let fontsPromise: Promise<void> | null = null

export const loadPdfFonts = (): Promise<void> => {
  if (!fontsPromise) {
    fontsPromise = Promise.all([
      import('./fonts.generated'),
      import('./fontMetrics.generated'),
    ])
      .then(([fonts, metrics]) => {
        setPdfFontMetrics(metrics.PDF_FONT_METRICS)
        Font.register({
          family: PDF_FONT,
          fonts: [
            { src: fonts.PUBLIC_SANS_400, fontWeight: 400 },
            { src: fonts.PUBLIC_SANS_700, fontWeight: 700 },
          ],
        })
        Font.register({
          family: PDF_FONT_TABULAR,
          fonts: [
            { src: fonts.PUBLIC_SANS_TABULAR_400, fontWeight: 400 },
            { src: fonts.PUBLIC_SANS_TABULAR_700, fontWeight: 700 },
          ],
        })
        Font.register({
          family: PDF_FONT_HEADING,
          fonts: [
            { src: fonts.OUTFIT_400, fontWeight: 400 },
            { src: fonts.OUTFIT_700, fontWeight: 700 },
            { src: fonts.OUTFIT_800, fontWeight: 800 },
          ],
        })
      })
      .catch((error) => {
        fontsPromise = null
        throw error
      })
  }
  return fontsPromise
}
