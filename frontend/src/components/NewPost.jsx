import { useEffect, useRef, useState } from 'react'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Icon } from '@astryxdesign/core/Icon'
import { IconButton } from '@astryxdesign/core/IconButton'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { TextArea } from '@astryxdesign/core/TextArea'
import { ImagePlus, X } from 'lucide-react'
import api, { errorText, photoProblem, PHOTO_TYPES } from '../api'
import { useAuth } from '../AuthContext'
import Avatar from './Avatar'

const MAX = 280

/** Write a short post, with up to one photo. */
export default function NewPost({ onCreated }) {
  const { user } = useAuth()
  const [text, setText] = useState('')
  const [photo, setPhoto] = useState(null) // { file, url }
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const picker = useRef(null)
  const tooLong = [...text.trim()].length > MAX
  const ready = (text.trim() || photo) && !tooLong

  // Let go of the preview when it is replaced or removed
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url) }, [photo])

  const choose = (file) => {
    if (!file) return
    const problem = photoProblem(file)
    if (problem) return setError(problem)
    setError('')
    setPhoto({ file, url: URL.createObjectURL(file) })
  }

  const submit = async (e) => {
    e.preventDefault()
    if (saving || !ready) return
    setSaving(true); setError('')
    const fd = new FormData()
    fd.append('body', text.trim())
    if (photo) fd.append('image', photo.file)
    try {
      const r = await api.post('/posts/', fd)
      onCreated?.(r.data)
      setText(''); setPhoto(null)
    } catch (err) { setError(errorText(err)) }
    setSaving(false)
  }

  return (
    <form onSubmit={submit}>
      <HStack gap={3} vAlign="start">
        <Avatar user={user} size={40} />
        <StackItem size="fill" style={{ minWidth: 0 }}>
          <VStack gap={3}>
            <TextArea
              label="New post" isLabelHidden rows={2} placeholder="What did you shoot?" maxLength={MAX} value={text} onChange={setText}
              onPaste={(e) => { const file = [...e.clipboardData.files].find((f) => f.type.startsWith('image/')); if (file) { e.preventDefault(); choose(file) } }}
            />
            {photo && (
              <div style={{ position: 'relative' }}>
                <img src={photo.url} alt="The photo you picked" style={{ display: 'block', width: '100%', maxHeight: 360, objectFit: 'cover', borderRadius: 'var(--radius-element)' }} />
                <IconButton label="Remove photo" icon={<Icon icon={X} color="inherit" />} onClick={() => setPhoto(null)} style={{ position: 'absolute', top: 8, right: 8, background: 'var(--color-background-card)' }} />
              </div>
            )}
            {error && <Banner status="error" title={error} />}
            <HStack gap={2} hAlign="between" vAlign="center">
              <input ref={picker} type="file" accept={PHOTO_TYPES} hidden onChange={(e) => { choose(e.target.files[0]); e.target.value = '' }} />
              <Button variant="ghost" label={photo ? 'Change photo' : 'Add photo'} icon={<Icon icon={ImagePlus} color="inherit" />} onClick={() => picker.current.click()} />
              <Button type="submit" label="Post" variant="primary" isDisabled={!ready} isLoading={saving} />
            </HStack>
          </VStack>
        </StackItem>
      </HStack>
    </form>
  )
}
