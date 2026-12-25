import { useState } from 'react'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Center } from '@astryxdesign/core/Center'
import { Link } from '@astryxdesign/core/Link'
import { TextInput } from '@astryxdesign/core/TextInput'
import api, { errorText } from '../api'
import FormCard from '../components/FormCard'

export default function ForgotPassword() {
  const [account, setAccount] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    if (!account.trim()) return setError('Enter your username or email')
    setBusy(true); setError('')
    try {
      await api.post('/auth/forgot-password/', { account })
      setSent(true)
    } catch (err) { setError(errorText(err)) }
    setBusy(false)
  }

  const back = <Center axis="horizontal"><Link href="/login" type="supporting">Back to log in</Link></Center>
  if (sent) {
    return (
      <FormCard title="Check your email" detail="If that account has an email address, we've sent it a link to choose a new password. It works for one hour. Look in spam if you can't see it.">
        {back}
      </FormCard>
    )
  }
  return (
    <FormCard title="Forgot your password?" detail="We'll email you a link to choose a new one." onSubmit={submit}>
      {error && <Banner status="error" title={error} />}
      <TextInput label="Username or email" size="lg" htmlName="username" autoComplete="username" autoCapitalize="none" hasAutoCorrect={false} hasSpellCheck={false} value={account} onChange={setAccount} />
      <Button type="submit" label="Email me a link" variant="primary" size="lg" width="100%" isLoading={busy} />
      {back}
    </FormCard>
  )
}
