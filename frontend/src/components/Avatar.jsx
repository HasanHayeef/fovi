import { Avatar as AstryxAvatar } from '@astryxdesign/core/Avatar'
import { displayName, mediaUrl } from '../api'

export default function Avatar({ user, size = 40, ...rest }) {
  return <AstryxAvatar size={size} name={displayName(user) || '?'} src={mediaUrl(user?.avatar) || undefined} tooltip={false} {...rest} />
}
