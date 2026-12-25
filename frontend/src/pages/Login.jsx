import { useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Center } from '@astryxdesign/core/Center'
import { VStack } from '@astryxdesign/core/Layout'
import { Link } from '@astryxdesign/core/Link'
import { Heading, Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { errorText } from '../api'
import { useAuth } from '../AuthContext'
import { afterLogin } from '../nextPage'

export default function Login() {
  const { login, user } = useAuth()
  const [params] = useSearchParams()
  const [form, setForm] = useState({ username: '', password: '' })
  const [error, setError] = useState('')
  const [showMissing, setShowMissing] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    setError('')
    const missing = !form.username.trim() || !form.password
    setShowMissing(missing)
    if (missing) return
    setBusy(true)
    try {
      await login(form.username, form.password)
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  const missingStatus = (isMissing, message) => (showMissing && isMissing ? { type: 'error', message } : undefined)

  if (user) return <Navigate to={afterLogin(params, user)} replace />
  return (
    <Center axis="horizontal" padding={6}>
      <Card padding={8} width="100%" maxWidth={400}>
        <form onSubmit={submit} noValidate>
          <VStack gap={4}>
            <VStack gap={1} hAlign="center">
              <Heading level={2} accessibilityLevel={1}>Welcome back</Heading>
              <Text type="body" color="secondary">Log in to your fovi account</Text>
            </VStack>
            {error && <Banner status="error" title={error} />}
            <TextInput
              label="Username"
              size="lg"
              htmlName="username"
              autoComplete="username"
              autoCapitalize="none"
              hasAutoCorrect={false}
              hasSpellCheck={false}
              value={form.username}
              onChange={(username) => setForm({ ...form, username })}
              status={missingStatus(!form.username.trim(), 'Enter your username')}
            />
            <TextInput
              label="Password"
              type="password"
              size="lg"
              htmlName="password"
              autoComplete="current-password"
              value={form.password}
              onChange={(password) => setForm({ ...form, password })}
              status={missingStatus(!form.password, 'Enter your password')}
            />
            <Button type="submit" label="Log in" variant="primary" size="lg" width="100%" isLoading={busy} />
            <VStack gap={1} hAlign="center">
              <Link href="/forgot-password" type="supporting">Forgot password?</Link>
              <Text type="supporting" color="secondary">
                New here? <Link href={`/register?${params}`} type="supporting">Create an account</Link>
              </Text>
            </VStack>
          </VStack>
        </form>
      </Card>
    </Center>
  )
}
