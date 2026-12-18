import { Text } from '@react-pdf/renderer'
import type { TextProps } from '@react-pdf/renderer'
import type { ComponentProps, PropsWithChildren, ReactNode } from 'react'
import { fitFontSize, fontSizeAtScale, resolveTypography } from './fitText'
import type { FitEnvelope } from './fitText'

type FcnTextProps = Omit<PropsWithChildren<TextProps>, 'hyphenationCallback'> & {
  children?: ReactNode
  fit?: FitEnvelope
  scale?: number
}

const plainText = (node: ReactNode): string => {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(plainText).join('')
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  throw new Error('FcnText fit/scale requires plain text children.')
}

export const FcnText = ({ fit, scale, children, style, ...rest }: FcnTextProps) => {
  const text = fit || scale !== undefined ? plainText(children) : ''
  let finalStyle: TextProps['style'] = style
  if (text.length > 0 && fit) {
    const typography = resolveTypography(style)
    const fitted = fitFontSize({ ...typography, ...fit, text })
    if (fitted < typography.fontSize - 1e-9) {
      finalStyle = [style, { fontSize: fitted }].flat() as TextProps['style']
    }
  } else if (text.length > 0 && scale !== undefined) {
    const typography = resolveTypography(style)
    const scaled = fontSizeAtScale(typography.fontSize, scale)
    if (scaled < typography.fontSize - 1e-9) {
      finalStyle = [style, { fontSize: scaled }].flat() as TextProps['style']
    }
  }
  return (
    <Text {...(rest as PropsWithChildren<TextProps>)} style={finalStyle}>
      {children}
    </Text>
  )
}
