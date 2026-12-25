import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Grid } from '@astryxdesign/core/Grid'
import { Icon } from '@astryxdesign/core/Icon'
import { Link } from '@astryxdesign/core/Link'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { Heading, Text } from '@astryxdesign/core/Text'
import { TextArea } from '@astryxdesign/core/TextArea'
import { Token } from '@astryxdesign/core/Token'
import { CalendarPlus, MessageCircle } from 'lucide-react'
import api, { CATEGORIES, displayName, errorText, money, safeUrl } from '../api'
import { useAuth } from '../AuthContext'
import Avatar from '../components/Avatar'
import AvatarUpload from '../components/AvatarUpload'
import Calendar from '../components/Calendar'
import CategoryIcon from '../components/CategoryIcon'
import Cover from '../components/Cover'
import { LocationMeta } from '../components/Meta'
import Page, { Loading } from '../components/Page'
import LoadError from '../components/LoadError'
import PageEnd from '../components/PageEnd'
import PostCard from '../components/PostCard'
import { loginHref } from '../nextPage'
import useLoad from '../useLoad'
import usePages from '../usePages'

const longDate = (iso) => new Date(`${iso}T00:00`).toLocaleDateString('default', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })

function PackageCard({ pkg: p, onBook }) {
  return (
    <Card height="100%">
      <VStack gap={3} height="100%">
        <VStack gap={1}>
          <Heading level={4} accessibilityLevel={2}>{p.name}</Heading>
          <Text type="display-3">{money(p.price)}</Text>
          <Text type="supporting" color="secondary">{p.duration_hours} hour{p.duration_hours > 1 && 's'}</Text>
        </VStack>
        <StackItem size="fill">
          <VStack gap={2}>
            {p.deliverables && <HStack gap={2}><Icon icon="check" size="sm" color="accent" /><Text>{p.deliverables}</Text></HStack>}
            {p.description && <Text color="secondary">{p.description}</Text>}
          </VStack>
        </StackItem>
        {onBook && <Button label={`Book ${p.name}`} variant="primary" width="100%" onClick={onBook} />}
      </VStack>
    </Card>
  )
}

const ring = { borderRadius: '50%', boxShadow: '0 0 0 4px var(--color-background-card)' }

export default function CreatorProfile() {
  const { id } = useParams()
  return <Profile key={id} id={id} />
}

function Profile({ id }) {
  const { user } = useAuth()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const { data: creator, setData: setCreator, error, reload } = useLoad(`/creators/${id}/`)
  const list = usePages('/posts/', { creator: id }, 20)
  const { items: posts, setItems: setPosts } = list
  const tab = params.get('tab') // in the address, so "Hire" links work from this page too
  const setTab = (t) => setParams({ tab: t }, { replace: true, state: { keepScroll: true } })
  const [booking, setBooking] = useState({ date: '', package: '', note: '' })
  const [msg, setMsg] = useState({ error: '', ok: '' })
  const [busy, setBusy] = useState(false)
  const [calKey, setCalKey] = useState(0)

  useEffect(() => { if (creator) document.title = `${displayName(creator.user)} · fovi` }, [creator])

  if (error && error.response?.status !== 404) return <Page><LoadError headingLevel={1} onRetry={reload} /></Page>
  if (error) return <Page><EmptyState headingLevel={1} title="Creator not found" actions={<Button label="Find creators" href="/explore" variant="primary" />} /></Page>
  if (!creator) return <Loading />

  const isMe = user?.id === creator.user.id
  const cat = CATEGORIES[creator.category]
  const tabs = ['posts', 'packages', 'calendar', ...(isMe ? [] : ['book'])]
  const active = tabs.includes(tab) ? tab : 'posts'
  const pkg = creator.packages.find((p) => String(p.id) === booking.package)
  const update = (patch) => setBooking((b) => ({ ...b, ...patch }))

  const book = async (e) => {
    e.preventDefault()
    if (busy) return
    if (!user) return nav(loginHref(`/creators/${id}?tab=book`))
    setMsg({ error: '', ok: '' })
    setBusy(true)
    try {
      await api.post('/bookings/', { creator: creator.id, date: booking.date, package: booking.package || null, note: booking.note })
      setMsg({ ok: `Booking request sent for ${longDate(booking.date)}! ${creator.user.first_name || creator.user.username} will accept or decline.` })
      setBooking({ date: '', package: '', note: '' })
      setCalKey((k) => k + 1)
    } catch (err) { setMsg({ error: errorText(err) }) }
    setBusy(false)
  }

  return (
    <Page>
      <Card padding={0} style={{ overflow: 'hidden' }}>
        <Cover category={creator.category} image={creator.cover} height={180} />
        <VStack gap={4} padding={5}>
          <HStack gap={4} wrap="wrap" vAlign="start">
            <div style={{ marginTop: -68 }}>
              {isMe
                ? <AvatarUpload size={96} avatarStyle={ring} onSaved={(u) => { setCreator((c) => ({ ...c, user: u })); setPosts((all) => all?.map((p) => ({ ...p, creator: { ...p.creator, user: u } }))) }} />
                : <Avatar user={creator.user} size={96} style={ring} />}
            </div>
            <StackItem size="fill" style={{ minWidth: 240 }}>
              <VStack gap={2}>
                <VStack>
                  <Heading level={1}>{displayName(creator.user)}</Heading>
                  {creator.headline && <Text type="large">{creator.headline}</Text>}
                </VStack>
                <HStack gap={2} wrap="wrap" vAlign="center">
                  <Token label={cat.label} icon={<CategoryIcon category={creator.category} size="xsm" />} color="gray" />
                  {creator.location && <LocationMeta location={creator.location} />}
                  <Text type="supporting" color="secondary">{creator.post_count} {creator.post_count === 1 ? 'post' : 'posts'}</Text>
                </HStack>
                {creator.portfolio_links?.length > 0 && (
                  <HStack gap={3} wrap="wrap">
                    {creator.portfolio_links.map((l, i) => <Link key={i} href={safeUrl(l.url)} target="_blank" rel="noreferrer">{l.label || l.url}</Link>)}
                  </HStack>
                )}
              </VStack>
            </StackItem>
            <HStack gap={2}>
              {isMe ? <Button label="Edit in studio" variant="primary" href="/studio" /> : (
                <>
                  <Button label="Book" variant="primary" icon={<Icon icon={CalendarPlus} color="inherit" />} onClick={() => setTab('book')} />
                  <Button label="Message" icon={<Icon icon={MessageCircle} color="inherit" />} href={`/messages?to=${creator.user.id}`} />
                </>
              )}
            </HStack>
          </HStack>
          {creator.bio && <Text as="p" display="block" style={{ whiteSpace: 'pre-wrap' }}>{creator.bio}</Text>}
          <TabList value={active} onChange={setTab} edge="outset">
            {tabs.map((t) => <Tab key={t} value={t} label={t[0].toUpperCase() + t.slice(1)} />)}
          </TabList>
        </VStack>
      </Card>

      {active === 'posts' && (
        <VStack gap={4} width="100%" maxWidth={680} style={{ marginInline: 'auto' }}>
          {!posts && !list.failed && <Loading />}
          {posts?.length === 0 && <Card><EmptyState title="No posts yet" /></Card>}
          {posts?.map((p) => <PostCard key={p.id} post={p} onDelete={(pid) => setPosts((all) => all.filter((x) => x.id !== pid))} />)}
          <PageEnd list={list} />
        </VStack>
      )}

      {active === 'packages' && (creator.packages.length === 0
        ? <Card><EmptyState title="No packages listed yet" /></Card>
        : (
          <Grid columns={{ minWidth: 250, repeat: 'fill' }} gap={4}>
            {creator.packages.map((p) => <PackageCard key={p.id} pkg={p} onBook={isMe ? undefined : () => { update({ package: String(p.id) }); setTab('book') }} />)}
          </Grid>
        ))}

      {active === 'calendar' && (
        <VStack width="100%" maxWidth={480} style={{ marginInline: 'auto' }}>
          <Card><Calendar creatorId={creator.id} refreshKey={calKey} onPick={isMe ? undefined : (date) => { update({ date }); setTab('book') }} /></Card>
        </VStack>
      )}

      {active === 'book' && (
        <Grid columns={{ minWidth: 300, max: 2 }} gap={4} align="start">
          <Card>
            <VStack gap={4}>
              <Heading level={4} accessibilityLevel={2}>1. Pick an available date</Heading>
              <Calendar creatorId={creator.id} refreshKey={calKey} selected={booking.date} onPick={(date) => update({ date })} />
            </VStack>
          </Card>
          <Card>
            <form onSubmit={book}>
              <VStack gap={4}>
                <Heading level={4} accessibilityLevel={2}>2. Tell them about the shoot</Heading>
                <Selector
                  label="Package" value={booking.package || 'custom'} onChange={(v) => update({ package: v === 'custom' ? '' : v })}
                  options={[{ value: 'custom', label: 'Custom / discuss price' }, ...creator.packages.map((p) => ({ value: String(p.id), label: `${p.name} — ${money(p.price)}` }))]}
                />
                <TextArea label="Details" isOptional rows={4} placeholder="Event type, location, timing…" value={booking.note} onChange={(note) => update({ note })} />
                <Card variant="muted" padding={3}>
                  <VStack gap={1}>
                    <Text>Date: <Text weight="bold">{booking.date ? longDate(booking.date) : 'Pick one on the calendar'}</Text></Text>
                    {pkg && <Text>Price: <Text weight="bold">{money(pkg.price)}</Text></Text>}
                  </VStack>
                </Card>
                {msg.error && <Banner status="error" title={msg.error} />}
                {msg.ok && <Banner status="success" title={msg.ok} />}
                <Button type="submit" variant="primary" size="lg" width="100%" isDisabled={!booking.date} isLoading={busy} label={user ? 'Send booking request' : 'Log in to book'} />
              </VStack>
            </form>
          </Card>
        </Grid>
      )}
    </Page>
  )
}
