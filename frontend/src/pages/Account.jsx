import { useState } from 'react'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Heading, Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useToast } from '@astryxdesign/core/Toast'
import api, { errorText } from '../api'
import { useAuth } from '../AuthContext'
import Page from '../components/Page'

/** One card that changes something about the account. `save` gets the current password. */
function Change({ title, detail, button, save, ready, children }) {
  const { user } = useAuth()
  const [current, setCurrent] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (busy || !ready || !current) return
    setBusy(true); setError('')
    try {
      await save(current)
      setCurrent('')
    } catch (err) { setError(errorText(err)) }
    setBusy(false)
  }

  return (
    <Card>
      <form onSubmit={submit} noValidate>
        {/* Tells password managers which account this is */}
        <input type="text" name="username" autoComplete="username" value={user.username} readOnly hidden />
        <VStack gap={4}>
          <VStack gap={1}>
            <Heading level={4} accessibilityLevel={2}>{title}</Heading>
            <Text color="secondary" display="block">{detail}</Text>
          </VStack>
          {children}
          <TextInput label="Current password" type="password" autoComplete="current-password" value={current} onChange={setCurrent} />
          {error && <Banner status="error" title={error} />}
          <HStack hAlign="end"><Button type="submit" variant="primary" label={button} isDisabled={!ready || !current} isLoading={busy} /></HStack>
        </VStack>
      </form>
    </Card>
  )
}

export default function Account() {
  const { user, setUser, saveSession } = useAuth()
  const toast = useToast()
  const [email, setEmail] = useState(user.email)
  const [password, setPassword] = useState('')

  const saveEmail = async (current_password) => {
    setUser((await api.post('/auth/email/', { email: email.trim(), current_password })).data)
    toast({ body: 'Email saved' })
  }
  const savePassword = async (current_password) => {
    saveSession((await api.post('/auth/password/', { new_password: password, current_password })).data)
    setPassword('')
    toast({ body: 'Password changed. Other devices are logged out.' })
  }

  return (
    <Page maxWidth={560}>
      <Heading level={1}>Account</Heading>
      {!user.email && <Banner status="warning" title="Add an email address" description="Without one, you can't get back in if you forget your password." />}
      <Change title="Email" detail="Only used to reset your password. Other people never see it." button="Save email" save={saveEmail} ready={email.trim() !== user.email}>
        <TextInput label="Email" type="email" autoComplete="email" value={email} onChange={setEmail} />
      </Change>
      <Change title="Password" detail="Changing it logs you out on your other devices." button="Change password" save={savePassword} ready={password.length >= 8}>
        <TextInput label="New password" type="password" description="At least 8 characters, and not a common one" autoComplete="new-password" value={password} onChange={setPassword} />
      </Change>
    </Page>
  )
}
