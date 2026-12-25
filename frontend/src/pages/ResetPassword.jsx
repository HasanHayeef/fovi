import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Center } from '@astryxdesign/core/Center'
import { Link } from '@astryxdesign/core/Link'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useToast } from '@astryxdesign/core/Toast'
import api, { errorText } from '../api'
import { useAuth } from '../AuthContext'
import FormCard from '../components/FormCard'

/** Opened from the emailed link: /reset-password#key */
export default function ResetPassword() {
  const { saveSession } = useAuth()
  const nav = useNavigate()
  const toast = useToast()
  const [key] = useState(() => window.location.hash.slice(1))
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Don't leave the key in the address bar or the browser history
  useEffect(() => { window.history.replaceState(window.history.state, '', '/reset-password') }, [])

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    if (password.length < 8) return setError('Use at least 8 characters')
    setBusy(true); setError('')
    try {
      const u = saveSession((await api.post('/auth/reset-password/', { key, new_password: password })).data)
      toast({ body: 'Password changed. You are logged in.' })
      nav(u.role === 'creator' ? '/studio' : '/', { replace: true })
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  const again = <Center axis="horizontal"><Link href="/forgot-password" type="supporting">Ask for a new link</Link></Center>
  if (!key) return <FormCard title="Open the link again" detail="Use the link from your email, or ask for a new one.">{again}</FormCard>
  return (
    <FormCard title="Choose a new password" detail="This logs you out everywhere else." onSubmit={submit}>
      {error && <Banner status="error" title={error} />}
      <TextInput label="New password" type="password" size="lg" htmlName="new-password" description="At least 8 characters, and not a common one" autoComplete="new-password" value={password} onChange={setPassword} />
      <Button type="submit" label="Save password" variant="primary" size="lg" width="100%" isLoading={busy} />
      {again}
    </FormCard>
  )
}
