import { useEffect, useRef, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Center } from '@astryxdesign/core/Center'
import { Grid } from '@astryxdesign/core/Grid'
import { Icon } from '@astryxdesign/core/Icon'
import { VStack } from '@astryxdesign/core/Layout'
import { Link } from '@astryxdesign/core/Link'
import { SelectableCard } from '@astryxdesign/core/SelectableCard'
import { SelectableCardGroup } from '@astryxdesign/core/SelectableCardGroup'
import { Heading, Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Clapperboard, Eye } from 'lucide-react'
import { CATEGORIES, errorText } from '../api'
import { useAuth } from '../AuthContext'
import { afterLogin } from '../nextPage'
import CategoryIcon from '../components/CategoryIcon'

const ROLES = [
  { value: 'creator', icon: <Icon icon={Clapperboard} size="lg" color="accent" />, title: 'Enroll as a creator', detail: 'Show my work and get hired' },
  { value: 'audience', icon: <Icon icon={Eye} size="lg" color="accent" />, title: 'Browse & hire', detail: 'Like, comment, message and book creators' },
]
const CATEGORY_OPTIONS = Object.entries(CATEGORIES).map(([value, c]) => ({ value, icon: <CategoryIcon category={value} size="lg" color="accent" />, title: c.label }))
const CALENDARS = [
  { value: 'available', title: 'Available all days', detail: "Mark the days you're busy" },
  { value: 'unavailable', title: 'Unavailable all days', detail: "Open up the days you're free" },
]

// Equal-width cards that stack when the form gets narrow
const cardGrid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 9rem), 1fr))' }

function Choice({ label, options, value, onChange }) {
  return (
    <SelectableCardGroup label={label} value={value} onChange={onChange} controlStyle={cardGrid}>
      {options.map((o) => (
        <SelectableCard key={o.value} value={o.value} label={o.title} padding={3}>
          <VStack gap={1} hAlign="start">
            {o.icon}
            <Text weight="bold" display="block">{o.title}</Text>
            {o.detail && <Text type="supporting" color="secondary" display="block">{o.detail}</Text>}
          </VStack>
        </SelectableCard>
      ))}
    </SelectableCardGroup>
  )
}

const FIELDS = ['category', 'first_name', 'last_name', 'username', 'email', 'password']

export default function Register() {
  const { register, user } = useAuth()
  const [params] = useSearchParams()
  const formRef = useRef(null)
  const [form, setForm] = useState({
    role: 'creator', category: '', default_availability: 'available',
    first_name: '', last_name: '', username: '', email: '', password: '',
  })
  const [errors, setErrors] = useState({}) // one message per field
  const [error, setError] = useState('') // anything not tied to a field
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const isCreator = form.role === 'creator'

  const set = (k) => (v) => {
    setForm((f) => ({ ...f, [k]: v }))
    setErrors((e) => ({ ...e, [k]: undefined }))
  }

  // After a failed submit, bring the first problem into view: the form is taller than a phone screen
  useEffect(() => {
    if (!attempt) return
    const first = formRef.current?.querySelector('[data-category-error], [aria-invalid="true"]')
    first?.scrollIntoView({ block: 'center' })
    if (first?.matches('input')) first.focus({ preventScroll: true })
  }, [attempt])

  const fail = (fieldErrors, message = '') => {
    setErrors(fieldErrors)
    setError(message)
    setAttempt((n) => n + 1)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    const found = {}
    if (isCreator && !form.category) found.category = 'Choose what kind of creator you are.'
    if (!/^[A-Za-z0-9_.-]{3,30}$/.test(form.username.trim())) found.username = 'Use 3 to 30 letters, numbers, dots, dashes or underscores'
    if (form.email && !formRef.current.elements.email.validity.valid) found.email = 'Enter a valid email address'
    if (form.password.length < 8) found.password = 'Use at least 8 characters'
    if (Object.keys(found).length) return fail(found)

    const payload = { ...form }
    if (!isCreator) { delete payload.category; delete payload.default_availability }
    setErrors({})
    setError('')
    setBusy(true)
    try {
      await register(payload)
    } catch (err) {
      const data = err?.response?.data
      const known = data && typeof data === 'object' ? FIELDS.filter((k) => data[k]) : []
      const onlyKnown = known.length > 0 && known.length === Object.keys(data).length
      fail(Object.fromEntries(known.map((k) => [k, [data[k]].flat().join(' ')])), onlyKnown ? '' : errorText(err))
      setBusy(false)
    }
  }

  const field = (k) => ({
    size: 'lg',
    htmlName: k,
    value: form[k],
    onChange: set(k),
    status: errors[k] ? { type: 'error', message: errors[k] } : undefined,
  })

  if (user) return <Navigate to={afterLogin(params, user)} replace />
  return (
    <Center axis="horizontal" padding={6}>
      <Card padding={8} width="100%" maxWidth={600}>
        <form ref={formRef} onSubmit={submit} noValidate>
          <VStack gap={5}>
            <VStack gap={1} hAlign="center">
              <Heading level={2} accessibilityLevel={1}>Join fovi</Heading>
              <Text type="body" color="secondary">Create your account</Text>
            </VStack>

            <Choice label="I want to…" options={ROLES} value={form.role} onChange={set('role')} />
            {isCreator && (
              <>
                <VStack gap={2}>
                  <Choice label="What kind of creator are you?" options={CATEGORY_OPTIONS} value={form.category || null} onChange={set('category')} />
                  {errors.category && <Banner status="error" title={errors.category} data-category-error="" />}
                </VStack>
                <Choice label="Default calendar" options={CALENDARS} value={form.default_availability} onChange={set('default_availability')} />
              </>
            )}

            <VStack gap={4}>
              <Grid columns={{ minWidth: 180, max: 2 }} gap={4}>
                <TextInput label="First name" isOptional autoComplete="given-name" {...field('first_name')} />
                <TextInput label="Last name" isOptional autoComplete="family-name" {...field('last_name')} />
              </Grid>
              <TextInput label="Username" autoComplete="username" autoCapitalize="none" hasAutoCorrect={false} hasSpellCheck={false} {...field('username')} />
              <TextInput label="Email" type="email" isOptional description="Needed to get back in if you forget your password" autoComplete="email" {...field('email')} />
              <TextInput label="Password" type="password" description="At least 8 characters, and not a common one" autoComplete="new-password" {...field('password')} />
            </VStack>

            {error && <Banner status="error" title={error} />}
            <Button type="submit" label="Create account" variant="primary" size="lg" width="100%" isLoading={busy} />
            <VStack hAlign="center">
              <Text type="supporting" color="secondary">
                Already have an account? <Link href={`/login?${params}`} type="supporting">Log in</Link>
              </Text>
            </VStack>
          </VStack>
        </form>
      </Card>
    </Center>
  )
}
