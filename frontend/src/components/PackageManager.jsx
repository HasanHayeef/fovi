import { Fragment, useState } from 'react'
import { useImperativeAlertDialog } from '@astryxdesign/core/AlertDialog'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Divider } from '@astryxdesign/core/Divider'
import { Grid } from '@astryxdesign/core/Grid'
import { NumberInput } from '@astryxdesign/core/NumberInput'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { TextArea } from '@astryxdesign/core/TextArea'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useToast } from '@astryxdesign/core/Toast'
import api, { errorText, money } from '../api'
import useLoad from '../useLoad'
import LoadError from './LoadError'
import { Loading } from './Page'

const EMPTY = { name: '', price: null, duration_hours: 1, deliverables: '', description: '' }

export default function PackageManager() {
  const toast = useToast()
  const dialog = useImperativeAlertDialog()
  const { data, setData: setList, error: loadError, reload } = useLoad('/packages/')
  const list = data ?? []
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  const [showMissing, setShowMissing] = useState(false)
  const [busy, setBusy] = useState(false)

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }))
  const reset = () => { setForm(EMPTY); setEditing(null); setError(''); setShowMissing(false) }
  const missing = (isMissing, message) => (showMissing && isMissing ? { type: 'error', message } : undefined)

  const save = async (e) => {
    e.preventDefault()
    if (busy) return
    setError('')
    const incomplete = !form.name.trim() || form.price == null
    setShowMissing(incomplete)
    if (incomplete) return
    setBusy(true)
    try {
      const r = editing ? await api.put(`/packages/${editing}/`, form) : await api.post('/packages/', form)
      setList((all) => [...all.filter((p) => p.id !== r.data.id), r.data].sort((a, b) => a.price - b.price))
      reset()
    } catch (err) { setError(errorText(err)) }
    setBusy(false)
  }

  const remove = (p) => dialog.show({
    title: `Delete the ${p.name} package?`,
    description: "Clients won't be able to book it any more. This can't be undone.",
    actionLabel: 'Delete',
    onAction: async () => {
      dialog.hide()
      try {
        await api.delete(`/packages/${p.id}/`)
        setList((all) => all.filter((x) => x.id !== p.id))
        if (editing === p.id) reset()
      } catch (err) { toast({ type: 'error', body: errorText(err) }) }
    },
  })

  if (loadError) return <LoadError isCompact onRetry={reload} />
  if (!data) return <Loading />
  return (
    <VStack gap={4}>
      {dialog.element}
      {list.length === 0 && <Text color="secondary">No packages yet. Add your first one below.</Text>}
      {list.map((p, i) => (
        <Fragment key={p.id}>
          {i > 0 && <Divider />}
          <HStack gap={3} vAlign="center" wrap="wrap">
            <StackItem size="fill" style={{ minWidth: 160 }}>
              <VStack>
                <Text weight="bold">{p.name}</Text>
                <Text type="supporting" color="secondary">{p.duration_hours}h{p.deliverables && ` · ${p.deliverables}`}</Text>
              </VStack>
            </StackItem>
            <Text weight="bold">{money(p.price)}</Text>
            <HStack gap={1}>
              <Button size="sm" label="Edit" onClick={() => { reset(); setEditing(p.id); setForm({ ...p, price: Number(p.price) }) }} />
              <Button size="sm" variant="ghost" label="Delete" onClick={() => remove(p)} />
            </HStack>
          </HStack>
        </Fragment>
      ))}

      <Card variant="muted">
        <form onSubmit={save}>
          <VStack gap={4}>
            <Heading level={4} accessibilityLevel={3}>{editing ? 'Edit package' : 'New package'}</Heading>
            <Grid columns={{ minWidth: 140, max: 3 }} gap={3}>
              <TextInput label="Name" placeholder="Wedding Day" value={form.name} onChange={set('name')} status={missing(!form.name.trim(), 'Name it')} />
              <NumberInput label="Price (₹)" min={1} value={form.price} onChange={set('price')} status={missing(form.price == null, 'Set a price')} />
              <NumberInput label="Hours" min={1} isIntegerOnly value={form.duration_hours} onChange={set('duration_hours')} />
            </Grid>
            <TextInput label="Deliverables" isOptional placeholder="50 edited photos + 3 min highlight" value={form.deliverables} onChange={set('deliverables')} />
            <TextArea label="Description" isOptional rows={2} value={form.description} onChange={set('description')} />
            {error && <Banner status="error" title={error} />}
            <HStack gap={2} hAlign="end">
              {editing && <Button label="Cancel" variant="ghost" onClick={reset} />}
              <Button type="submit" variant="primary" label={editing ? 'Update package' : 'Add package'} isLoading={busy} />
            </HStack>
          </VStack>
        </form>
      </Card>
    </VStack>
  )
}
