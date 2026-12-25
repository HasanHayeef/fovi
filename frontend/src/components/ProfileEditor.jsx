import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Divider } from '@astryxdesign/core/Divider'
import { FileInput } from '@astryxdesign/core/FileInput'
import { Grid } from '@astryxdesign/core/Grid'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { TextArea } from '@astryxdesign/core/TextArea'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useToast } from '@astryxdesign/core/Toast'
import api, { CATEGORIES, errorText, photoProblem, PHOTO_TYPES } from '../api'
import AvatarUpload from './AvatarUpload'

const NO_LINK = { label: '', url: '' }

export default function ProfileEditor({ profile, onSaved }) {
  const toast = useToast()
  const [form, setForm] = useState({
    headline: profile.headline, bio: profile.bio, location: profile.location, category: profile.category,
    portfolio_links: profile.portfolio_links?.length ? profile.portfolio_links : [NO_LINK],
  })
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }))
  const setLink = (i, k) => (v) => setForm((f) => ({ ...f, portfolio_links: f.portfolio_links.map((l, j) => (j === i ? { ...l, [k]: v } : l)) }))

  const save = async (e) => {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    try {
      const r = await api.patch('/creators/me/', { ...form, portfolio_links: form.portfolio_links.filter((l) => l.url) })
      onSaved(r.data)
      toast({ body: 'Profile saved' })
    } catch (err) { toast({ type: 'error', body: errorText(err) }) }
    setSaving(false)
  }

  const uploadCover = async (file) => {
    if (!file) return
    const problem = photoProblem(file)
    if (problem) return toast({ type: 'error', body: problem })
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('cover', file)
      onSaved((await api.patch('/creators/me/', fd)).data)
      toast({ body: 'Cover updated' })
    } catch (err) { toast({ type: 'error', body: errorText(err) }) }
    setUploading(false)
  }

  return (
    <VStack gap={4}>
      <Grid columns={{ minWidth: 180, max: 2 }} gap={4}>
        <VStack gap={2}>
          <Text type="label">Profile photo</Text>
          <AvatarUpload size={72} />
        </VStack>
        <FileInput label="Cover image" accept={PHOTO_TYPES} placeholder="Upload a cover" value={null} onChange={uploadCover} isLoading={uploading} />
      </Grid>
      <Divider />
      <form onSubmit={save}>
        <VStack gap={4}>
          <Grid columns={{ minWidth: 180, max: 2 }} gap={4}>
            <Selector label="Category" options={Object.entries(CATEGORIES).map(([value, c]) => ({ value, label: c.label }))} value={form.category} onChange={set('category')} />
            <TextInput label="Location" value={form.location} onChange={set('location')} />
          </Grid>
          <TextInput label="Headline" placeholder="Cinematic wedding films across India" value={form.headline} onChange={set('headline')} />
          <TextArea label="About you" rows={4} placeholder="Your style, experience and gear" value={form.bio} onChange={set('bio')} />
          <Heading level={5} accessibilityLevel={3}>Portfolio links</Heading>
          {form.portfolio_links.map((l, i) => (
            <Grid key={i} columns={{ minWidth: 180, max: 2 }} gap={2}>
              <TextInput label={`Link ${i + 1} name`} isLabelHidden placeholder="Instagram, YouTube…" value={l.label} onChange={setLink(i, 'label')} />
              <TextInput label={`Link ${i + 1} address`} isLabelHidden type="url" placeholder="https://…" value={l.url} onChange={setLink(i, 'url')} />
            </Grid>
          ))}
          <HStack gap={2} hAlign="between" wrap="wrap">
            <Button label="Add link" onClick={() => set('portfolio_links')([...form.portfolio_links, NO_LINK])} />
            <Button type="submit" variant="primary" label="Save profile" isLoading={saving} />
          </HStack>
        </VStack>
      </form>
    </VStack>
  )
}
