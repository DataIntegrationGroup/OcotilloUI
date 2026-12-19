import { Image, View } from '@react-pdf/renderer'
import type { BaseRecord } from '@refinedev/core'
import { text } from '../model/format'
import type { AssetLike } from '../model/types'
import { PHOTO_WIDTH } from '../styles/layout'
import { fcnStyles as s } from '../styles/sheet'
import { FcnText } from './FcnText'
import { resolveTypography } from './fitText'

export const Photos = ({ images }: { images: BaseRecord[] }) => {
  const capType = resolveTypography(s.cap)
  const capFit = {
    width: PHOTO_WIDTH,
    height: capType.fontSize * capType.lineHeight,
    lines: 1,
  }
  return (
    <View style={s.photos}>
      {(images as AssetLike[]).map((asset, i) => {
        const name = text(asset?.name)
        return (
          <View key={asset?.id ?? i} style={s.photo} wrap={false}>
            <View style={s.photoFrame}>
              <Image src={asset.signed_url ?? undefined} style={s.photoImage} />
            </View>
            <View style={s.capCol}>
              <FcnText style={s.cap} fit={capFit}>
                {name}
              </FcnText>
            </View>
          </View>
        )
      })}
      {images.length > 0 ? <FcnText style={s.stackcap}>Most recently updated photos</FcnText> : null}
    </View>
  )
}
