/**
 * PDF fonts — registered once for every react-pdf document that imports this
 * module. Static per-weight faces (400 + 700) so react-pdf selects a real face
 * by `fontWeight` instead of synthesising one; data URLs from
 * fonts.generated.ts so the browser bundle and the Node render harness load
 * the same bytes.
 *
 *   - 'Public Sans': body / labels (mockup --font-sans)
 *   - 'Outfit':      sheet titles and headings (mockup --font-heading)
 */
import { Font } from '@react-pdf/renderer'
import {
  OUTFIT_400,
  OUTFIT_700,
  PUBLIC_SANS_400,
  PUBLIC_SANS_700,
} from './fonts.generated'

export const PDF_FONT = 'Public Sans'
export const PDF_FONT_HEADING = 'Outfit'

/** Bold = same family, weight 700 — spread into a style object. */
export const PDF_FONT_BOLD = { fontFamily: PDF_FONT, fontWeight: 700 } as const
export const PDF_FONT_HEADING_BOLD = {
  fontFamily: PDF_FONT_HEADING,
  fontWeight: 700,
} as const

let registered = false

export const registerPdfFonts = () => {
  if (registered) return
  registered = true
  Font.register({
    family: PDF_FONT,
    fonts: [
      { src: PUBLIC_SANS_400, fontWeight: 400 },
      { src: PUBLIC_SANS_700, fontWeight: 700 },
    ],
  })
  Font.register({
    family: PDF_FONT_HEADING,
    fonts: [
      { src: OUTFIT_400, fontWeight: 400 },
      { src: OUTFIT_700, fontWeight: 700 },
    ],
  })
}

registerPdfFonts()
