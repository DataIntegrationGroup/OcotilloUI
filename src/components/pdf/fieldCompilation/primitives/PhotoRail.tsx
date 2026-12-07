import { Image, Text, View } from '@react-pdf/renderer'
import type { BaseRecord } from '@refinedev/core'
import { text } from '../model/format'
import type { AssetLike } from '../model/types'
import { fcnStyles as s } from '../styles/sheet'

export const Photos = ({ images }: { images: BaseRecord[] }) => (
  <View style={s.photos}>
    {(images as AssetLike[]).map((asset, i) => {
      const name = text(asset?.name)
      return (
        <View key={asset?.id ?? i} style={s.photo} wrap={false}>
          <View style={s.photoFrame}>
            <Image src={asset.signed_url ?? undefined} style={s.photoImage} />
          </View>
          <View style={s.capCol}>
            {/* Mockup pass 8: the file name stands in as the caption until Liz
                supplies real ones ("file name for now - caption eventually"). */}
            <Text style={s.cap}>{name}</Text>
          </View>
        </View>
      )
    })}
    {images.length > 0 ? <Text style={s.stackcap}>Most recently updated photos</Text> : null}
  </View>
)
