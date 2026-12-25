import { useRef, useState } from 'react'
import { Icon } from '@astryxdesign/core/Icon'
import { IconButton } from '@astryxdesign/core/IconButton'
import { useToast } from '@astryxdesign/core/Toast'
import { Camera } from 'lucide-react'
import api, { errorText, photoProblem, PHOTO_TYPES } from '../api'
import { useAuth } from '../AuthContext'
import Avatar from './Avatar'

/** Your own profile photo, with a camera button that changes it. */
export default function AvatarUpload({ size, onSaved, avatarStyle }) {
  const { user, setUser } = useAuth()
  const toast = useToast()
  const picker = useRef(null)
  const [saving, setSaving] = useState(false)

  const upload = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    const problem = photoProblem(file)
    if (problem) return toast({ type: 'error', body: problem })
    setSaving(true)
    try {
      const fd = new FormData()
      fd.append('avatar', file)
      const { data } = await api.patch('/auth/me/', fd)
      setUser(data)
      onSaved?.(data)
      toast({ body: 'Profile photo updated' })
    } catch (err) { toast({ type: 'error', body: errorText(err) }) }
    setSaving(false)
  }

  return (
    <div style={{ position: 'relative', width: size, flexShrink: 0 }}>
      <Avatar user={user} size={size} style={avatarStyle} />
      <input ref={picker} type="file" accept={PHOTO_TYPES} hidden onChange={upload} />
      <IconButton
        label={user.avatar ? 'Change profile photo' : 'Add profile photo'} size="sm" isLoading={saving} onClick={() => picker.current.click()}
        icon={<Icon icon={Camera} size="sm" color="inherit" />}
        style={{ position: 'absolute', right: -6, bottom: -6, borderRadius: '50%', background: 'var(--color-background-card)' }}
      />
    </div>
  )
}
