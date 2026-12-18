import type { IContact } from '@/interfaces/ocotillo'
import { mobileOf } from '../model/format'
import { fitFontSize, resolveTypography, wrapLines } from '../primitives/fitText'
import { RULED_LABEL_WIDTH, RULED_RIGHT_INSET } from './layout'
import { fcnStyles as s } from './sheet'

const IDENT_HEIGHT = 4 * 11 + 3 * 2 + 2.52 + 0.75
const CONTACTS_PAD_BOTTOM = 2.2
const CONTACTS_BORDER = 0.75
const RULE_PITCH_PT = 12
const LINE_HEIGHT_MULT = RULE_PITCH_PT / 8.5
const CAPTION_LINE = 7 * 1.3
const EMPTY_GAPS_TOTAL = 20

const cardHeight = (rows: number): number => 9.4 + 12 * rows

export const contactsBlockHeight = (primary?: IContact, secondary?: IContact): number => {
  const p = primary ? cardHeight(mobileOf(primary) ? 4 : 3) : 0
  const sCard = secondary ? cardHeight(3) : 0
  return Math.max(p, sCard, cardHeight(3)) + CONTACTS_PAD_BOTTOM + CONTACTS_BORDER
}

export const ruledFieldRenderedHeight = (
  text: string,
  lines: number,
  minH: number,
  areaWidth: number
): number => {
  if (!text.trim()) return minH
  const request = {
    width: areaWidth,
    height: lines * RULE_PITCH_PT,
    lines,
    ...resolveTypography({ fontSize: 8.5, lineHeight: LINE_HEIGHT_MULT }),
    text,
  }
  const wrapped = wrapLines(text, request, 8.5)
  if (
    wrapped.length <= lines &&
    wrapped.every((l) => l.width <= request.width + 1e-6) &&
    wrapped.length * 8.5 * LINE_HEIGHT_MULT <= request.height + 1e-6
  ) {
    return Math.max(minH, wrapped.length * RULE_PITCH_PT)
  }
  let low = 0.25
  let high = 8.5
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2
    const req = { ...request, fontSize: mid }
    const w = wrapLines(text, req, mid)
    if (
      w.every((l) => l.width <= req.width + 1e-6) &&
      w.length * mid * LINE_HEIGHT_MULT <= request.height + 1e-6
    ) {
      low = mid
    } else high = mid
  }
  return Math.max(minH, wrapped.length * low * LINE_HEIGHT_MULT)
}

export const photosRailHeight = (count: number): number =>
  count === 0
    ? 0
    : count * (78 + 0.5 * 2 + CAPTION_LINE) +
      count * 4 +
      1 +
      7 * 1.25 +
      3.3 +
      0.985

const topBlockSum = (inputs: {
  primaryContact?: IContact
  secondaryContact?: IContact
  locationNotes: string
  directions: string
  mpDescription: string
  width: number
}): { aStack: number; rowTarget: number } => {
  const fixedHeights = [
    ruledFieldRenderedHeight('', 3, 34.64, inputs.width - RULED_LABEL_WIDTH - RULED_RIGHT_INSET - 7.5),
    ruledFieldRenderedHeight(inputs.locationNotes, 3, 35.06, inputs.width - RULED_LABEL_WIDTH - RULED_RIGHT_INSET),
    ruledFieldRenderedHeight(inputs.directions, 3, 35.3, inputs.width - RULED_LABEL_WIDTH - RULED_RIGHT_INSET),
    ruledFieldRenderedHeight(inputs.mpDescription, 2, 26.4, inputs.width - RULED_LABEL_WIDTH - RULED_RIGHT_INSET),
  ]
  const aStack =
    IDENT_HEIGHT +
    contactsBlockHeight(inputs.primaryContact, inputs.secondaryContact) +
    fixedHeights.reduce((sum, value) => sum + value, 0)
  return { aStack, rowTarget: aStack + EMPTY_GAPS_TOTAL }
}

export const fnFlexGeometry = (inputs: {
  primaryContact?: IContact
  secondaryContact?: IContact
  locationNotes: string
  directions: string
  mpDescription: string
  measuringNotes: string
  photoCount: number
  width: number
}): { q0: number; notesEnvelope: number; rowTarget: number } => {
  const { aStack, rowTarget: baseRow } = topBlockSum(inputs)
  const railH = photosRailHeight(inputs.photoCount)
  const rowTarget = Math.max(baseRow, railH)
  const slack = rowTarget - aStack
  if (!inputs.measuringNotes.trim()) {
    return { q0: slack / 5, notesEnvelope: slack / 5, rowTarget }
  }
  const areaWidth = inputs.width - RULED_LABEL_WIDTH - RULED_RIGHT_INSET
  const contentTypography = resolveTypography(s.ruledText)
  const nominalLines = wrapLines(
    inputs.measuringNotes,
    {
      width: areaWidth,
      height: Number.POSITIVE_INFINITY,
      ...contentTypography,
      text: inputs.measuringNotes,
    },
    contentTypography.fontSize
  ).length
  const notesEnvelope = Math.min(nominalLines * RULE_PITCH_PT, slack)
  const q0 = (slack - notesEnvelope) / 4
  return { q0, notesEnvelope, rowTarget }
}

export const measuringNotesFlexLayout = (
  value: string,
  width: number,
  envelope: number
): { height: number; labelSize: number; contentSize: number } => {
  const areaWidth = width - RULED_LABEL_WIDTH - RULED_RIGHT_INSET
  const labelTypography = resolveTypography(s.ruledLabel)
  const contentTypography = resolveTypography(s.ruledText)
  const labelRequest = {
    width: RULED_LABEL_WIDTH,
    height: envelope,
    lines: 1,
    ...labelTypography,
    text: 'Measurement Notes',
  }
  const labelSize = fitFontSize(labelRequest)
  const contentRequest = {
    width: areaWidth,
    height: envelope,
    ...contentTypography,
    text: value,
  }
  const contentSize = fitFontSize(contentRequest)
  const labelLines = wrapLines('Measurement Notes', { ...labelRequest, fontSize: labelSize }, labelSize).length
  const contentLines = wrapLines(value, { ...contentRequest, fontSize: contentSize }, contentSize).length
  const labelHeight = labelLines * labelSize * LINE_HEIGHT_MULT
  const contentHeight = contentLines * contentSize * LINE_HEIGHT_MULT
  return { height: Math.max(labelHeight, contentHeight), labelSize, contentSize }
}
